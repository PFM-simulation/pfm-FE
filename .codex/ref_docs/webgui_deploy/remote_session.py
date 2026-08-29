#!/usr/bin/env python3
"""
Paramiko-based SSH session manager with jump-host (bastion) support, used so
the web GUI can drive TDB/thermo/batch operations against a remote HPC host
that's only reachable through a whitelisted gateway machine.

Nothing here ever executes mpiexec/mpirun -- run_worker() only invokes
remote_worker.py, which itself only does TDB parsing, pycalphad calculations,
and batch *file* generation (see pfm_core.py / remote_worker.py docstrings).
"""
import json
import shlex
from pathlib import PurePosixPath

import paramiko


class RemoteSessionError(Exception):
    pass


def _connect_client(host, port, username, password=None, key_path=None, sock=None):
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    kwargs = dict(hostname=host, port=port or 22, username=username, timeout=15, sock=sock)
    if key_path:
        kwargs['key_filename'] = key_path
        kwargs['look_for_keys'] = False
    elif password:
        kwargs['password'] = password
        kwargs['look_for_keys'] = False
    else:
        # No explicit credential given -- fall back to ssh-agent / default
        # keys in ~/.ssh, exactly like a bare `ssh host` would.
        kwargs['look_for_keys'] = True
        kwargs['allow_agent'] = True
    client.connect(**kwargs)
    return client


class RemoteSession:
    def __init__(self):
        self.jump_client = None
        self.target_client = None
        self.sftp = None
        self.remote_dir = None
        self.remote_python = 'python3'
        self.project_root = None
        self.info = {}

    def is_connected(self):
        return bool(self.target_client and self.target_client.get_transport()
                    and self.target_client.get_transport().is_active())

    def connect(self, target_host, target_port, target_user,
                jump_host=None, jump_port=None, jump_user=None,
                jump_password=None, jump_key_path=None, target_password=None, target_key_path=None,
                remote_dir='~/.pfm_webgui', remote_python='python3', project_root=None):
        self.disconnect()
        use_jump = bool(jump_host)
        sock = None
        if use_jump:
            try:
                self.jump_client = _connect_client(jump_host, jump_port, jump_user,
                                                    password=jump_password, key_path=jump_key_path)
                jump_transport = self.jump_client.get_transport()
                dest_addr = (target_host, target_port or 22)
                local_addr = ('127.0.0.1', 0)
                sock = jump_transport.open_channel('direct-tcpip', dest_addr, local_addr, timeout=15)
            except Exception as e:
                self.disconnect()
                raise RemoteSessionError(f"Jump host connection failed: {e}")

        try:
            self.target_client = _connect_client(target_host, target_port, target_user,
                                                  password=target_password, key_path=target_key_path,
                                                  sock=sock)
        except Exception as e:
            self.disconnect()
            via = " (via jump host)" if use_jump else ""
            raise RemoteSessionError(f"Target host connection failed{via}: {e}")

        self.sftp = self.target_client.open_sftp()
        self.remote_python = remote_python or 'python3'
        self.project_root = project_root
        self.remote_dir = self._expand_remote_path(remote_dir or '~/.pfm_webgui')
        self._deploy_worker()

        ping = self.run_worker('ping', {})
        if ping.get('error'):
            raise RemoteSessionError(f"Remote worker did not respond: {ping['error']}")
        if not ping.get('pycalphad'):
            raise RemoteSessionError(
                "pycalphad is not importable in the remote Python environment "
                f"({self.remote_python}). Check the 'Remote Python' field.")
        self.info = {
            'jump_host': jump_host, 'target_host': target_host,
            'target_user': target_user, 'python_version': ping.get('python'),
            'remote_dir': self.remote_dir,
        }
        return self.info

    def disconnect(self):
        try:
            if self.sftp:
                self.sftp.close()
        except Exception:
            pass
        try:
            if self.target_client:
                self.target_client.close()
        except Exception:
            pass
        try:
            if self.jump_client:
                self.jump_client.close()
        except Exception:
            pass
        self.sftp = None
        self.target_client = None
        self.jump_client = None
        self.info = {}

    # -- remote path / fs helpers ------------------------------------------------
    def _expand_remote_path(self, path):
        # Substitute '~' ourselves rather than letting the remote shell do it --
        # shlex.quote()'ing the path (needed for safety with arbitrary paths
        # elsewhere) disables the shell's own tilde expansion, so a quoted
        # '~/foo' would otherwise become a literal directory named '~'.
        if path == '~' or path.startswith('~/'):
            stdout, _stderr, _code = self.run_command('echo $HOME')
            home = stdout.strip()
            if not home:
                return path
            return home + path[1:]
        return path

    def _require_connected(self):
        if not self.is_connected():
            raise RemoteSessionError("Not connected to a remote host")

    def run_command(self, cmd, input_data=None, timeout=60):
        self._require_connected()
        stdin, stdout, stderr = self.target_client.exec_command(cmd, timeout=timeout)
        if input_data is not None:
            stdin.write(input_data)
            stdin.channel.shutdown_write()
        out = stdout.read().decode('utf-8', errors='replace')
        err = stderr.read().decode('utf-8', errors='replace')
        code = stdout.channel.recv_exit_status()
        return out, err, code

    def detect_python(self):
        """Finds the python3 that would actually be used in the account's
        normal (interactive) login session -- i.e. after whatever
        `conda activate ...` or module-load lines live in ~/.bashrc have run --
        rather than trusting that a plain non-interactive `exec_command` picks
        the same one up. Forcing `-i` (interactive) makes bash treat itself as
        interactive regardless of where any `[ -z "$PS1" ] && return` guard
        sits in ~/.bashrc, so activation lines below such a guard still run
        here even though they might not for a bare `exec_command`."""
        self._require_connected()
        cmd = (
            "bash -ic '"
            "p=$(command -v python3 2>/dev/null); "
            "echo PYTHON_PATH=\"$p\"; "
            "if [ -n \"$p\" ]; then "
            "\"$p\" -c \"import pycalphad\" >/dev/null 2>&1 && echo PYCALPHAD_OK=1 || echo PYCALPHAD_OK=0; "
            "fi'"
        )
        out, err, code = self.run_command(cmd, timeout=30)
        result = {"python_path": None, "pycalphad_ok": None, "raw_output": out, "raw_error": err}
        for line in out.splitlines():
            line = line.strip()
            if line.startswith('PYTHON_PATH='):
                result["python_path"] = line[len('PYTHON_PATH='):].strip() or None
            elif line.startswith('PYCALPHAD_OK='):
                result["pycalphad_ok"] = line[len('PYCALPHAD_OK='):].strip() == '1'
        return result

    def _deploy_worker(self):
        self._require_connected()
        self.run_command(f'mkdir -p {shlex.quote(self.remote_dir)}')
        here = __import__('pathlib').Path(__file__).resolve().parent
        for fname in ('pfm_core.py', 'remote_worker.py'):
            local_path = here / fname
            remote_path = str(PurePosixPath(self.remote_dir) / fname)
            self.sftp.put(str(local_path), remote_path)

    def run_worker(self, op, args, timeout=None):
        """Run one remote_worker.py op over SSH exec, JSON in via stdin, JSON out
        via stdout. `timeout` is a hard cap (seconds); pass None for
        long-running ops (the cancel-flag mechanism is the intended way to
        stop those early, not a client-side timeout)."""
        self._require_connected()
        payload = json.dumps({"op": op, "args": args})
        worker_path = str(PurePosixPath(self.remote_dir) / 'remote_worker.py')
        cmd = f'{self.remote_python} {shlex.quote(worker_path)}'
        out, err, code = self.run_command(cmd, input_data=payload, timeout=timeout)
        out = out.strip()
        if not out:
            return {"error": err.strip() or f"Remote worker produced no output (exit {code})"}
        try:
            return json.loads(out.splitlines()[-1])
        except (ValueError, IndexError):
            return {"error": f"Could not parse remote worker output: {out[:500]}"}

    def write_cancel_flag(self, flag_path):
        self.run_command(f'touch {shlex.quote(flag_path)}')

    def clear_cancel_flag(self, flag_path):
        self.run_command(f'rm -f {shlex.quote(flag_path)}')

    # -- SFTP-backed file browsing (used by the Remote tab's file pickers) ------
    # Every method here resolves a leading '~' itself before touching SFTP --
    # SFTP servers do not perform shell-style tilde expansion, so a path that
    # still starts with '~' at this point would silently fail exists()/stat()
    # checks even though the directory is real (this bit the "Browse Remote..."
    # flow: the picked path round-tripped through listdir() with '~' intact).
    def _resolve(self, path):
        return self._expand_remote_path(path) if path.startswith('~') else path

    def listdir(self, path):
        self._require_connected()
        path = self._resolve(path)
        entries = []
        for attr in self.sftp.listdir_attr(path):
            entries.append({
                "name": attr.filename,
                "is_dir": bool(attr.st_mode and (attr.st_mode & 0o170000) == 0o040000),
                "size": attr.st_size,
            })
        entries.sort(key=lambda e: (not e['is_dir'], e['name'].lower()))
        return entries, path

    def read_file(self, path):
        self._require_connected()
        with self.sftp.open(self._resolve(path), 'r') as f:
            return f.read().decode('utf-8', errors='replace')

    def write_file(self, path, content):
        self._require_connected()
        with self.sftp.open(self._resolve(path), 'w') as f:
            f.write(content)

    def exists(self, path):
        self._require_connected()
        try:
            self.sftp.stat(self._resolve(path))
            return True
        except IOError:
            return False

    def upload_file(self, local_path, remote_path):
        self._require_connected()
        self.sftp.put(local_path, self._resolve(remote_path))

    def is_dir(self, path):
        self._require_connected()
        try:
            attr = self.sftp.stat(self._resolve(path))
            return bool(attr.st_mode and (attr.st_mode & 0o170000) == 0o040000)
        except IOError:
            return False

    def validate_project_root(self, path):
        """Checks whether `path` is usable as a project root: it just needs to
        exist as a directory. scripts/setup_fabric.sh is genuinely optional
        (copy_case_dependencies only copies it if present, batch generation
        works fine without it) so it's reported as an FYI, not a pass/fail
        condition -- and batch generation has nothing to do with git, so no
        repository checks belong here at all."""
        self._require_connected()
        result = {"path": path, "exists": False, "is_dir": False, "has_setup_fabric": False}
        if not self.exists(path):
            return result
        result["exists"] = True
        result["is_dir"] = self.is_dir(path)
        if not result["is_dir"]:
            return result
        result["has_setup_fabric"] = self.exists(f"{path.rstrip('/')}/scripts/setup_fabric.sh")
        return result

    def check_files(self, directory, filenames):
        """Checks whether each of `filenames` exists directly inside
        `directory` -- used to validate the Executable Folder (main.exe /
        tdb-reader.exe), which is the thing that actually determines whether
        a generated batch case can run at all."""
        self._require_connected()
        base = directory.rstrip('/')
        return {name: self.exists(f"{base}/{name}") for name in filenames}
