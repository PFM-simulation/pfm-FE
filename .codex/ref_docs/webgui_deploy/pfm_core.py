#!/usr/bin/env python3
"""
Pure computation core for the Phase-Field web GUI backend -- no Flask
dependency, so this module can run two ways:
  1. Imported in-process by app.py for local execution.
  2. Deployed (via SFTP) alongside remote_worker.py and imported on a remote
     HPC host, so the exact same pycalphad/batch-generation logic runs there
     instead of the local machine.

Keeping this Flask-free and side-effect-free (beyond explicit file I/O
arguments) is what makes "run locally" and "run on a remote host over SSH"
the same code path rather than two maintained implementations.
"""
import io
import itertools
import json
import os
import re
import shutil
import subprocess
import time
from datetime import datetime
from pathlib import Path

try:
    from pycalphad import Database, equilibrium, variables as v
    import numpy as np
    PYCALPHAD_AVAILABLE = True
except ImportError:
    PYCALPHAD_AVAILABLE = False

STANDARD_MASSES = {
    'AL': 26.9815385, 'SI': 28.085, 'FE': 55.845, 'ND': 144.242,
    'B': 10.81, 'BB': 10.81, 'C': 12.011, 'N': 14.007,
    'O': 15.999, 'P': 30.973762, 'S': 32.06, 'CU': 63.546,
    'MN': 54.938044, 'MG': 24.305, 'ZN': 65.38, 'TI': 47.867,
    'CR': 51.9961, 'NI': 58.6934, 'CO': 58.933194, 'MO': 95.95,
    'W': 183.84, 'V': 50.9415, 'NB': 92.90637, 'TA': 180.94788,
    'ZR': 91.224, 'HF': 178.49,
    'DY': 162.500, 'PR': 140.908, 'LA': 138.905, 'CE': 140.116,
    'SM': 150.36, 'GD': 157.25, 'TB': 158.925, 'HO': 164.930,
    'ER': 167.259, 'TM': 168.934, 'YB': 173.045, 'LU': 174.967,
    'EU': 151.964, 'Y': 88.906,
}

PARAM_DESCRIPTIONS = {
    'COOLRATE': 'Cooling rate (K/s)',
    'TSIM': 'Simulation temperature (K)',
    'WIDTHINT': 'Interface width parameter',
    'AAA2': 'Interface mobility coefficient',
    'SIGMASL': 'Solid-liquid interface energy (J/m^2)',
    'SIGMASS': 'Solid-solid interface energy (J/m^2)',
    'TIFACTOR': 'Thermal interface factor',
    'NPERIOD': 'Nucleation check period (steps)',
    'CRITDF': 'Critical driving force for nucleation (J/mol)',
    'GBMOB': 'Grain boundary mobility (m^4/(J*s))',
}


def require_pycalphad():
    if not PYCALPHAD_AVAILABLE:
        raise RuntimeError("pycalphad is not installed in this Python environment")


# ---------------------------------------------------------------------------
# TDB cleaning / loading (ported verbatim from _clean_tdb_file)
# ---------------------------------------------------------------------------
def clean_tdb_file(tdb_path):
    base_name, ext = os.path.splitext(tdb_path)
    cleaned_path = f"{base_name}_pycalphad{ext}"
    if os.path.exists(cleaned_path):
        os.remove(cleaned_path)

    with open(tdb_path, 'rb') as f:
        raw_data = f.read()

    if raw_data.startswith(b'\xef\xbb\xbf'):
        raw_data = raw_data[3:]

    content = None
    for enc in ('utf-8-sig', 'latin-1', 'utf-8', 'cp1252'):
        try:
            content = raw_data.decode(enc)
            break
        except (UnicodeDecodeError, LookupError):
            continue
    if content is None:
        raise Exception("Failed to read file with supported encodings")

    if '\xa0' in content:
        content = content.replace('\xa0', ' ')

    if '\r\n' in content:
        content = content.replace('\r\n', '\n')
    elif '\r' in content:
        content = content.replace('\r', '\n')

    if content.startswith('﻿'):
        content = content.lstrip('﻿')

    pattern = r'(\s+N)\s+.*?(!)'
    content = re.sub(pattern, r'\1 \2', content, flags=re.DOTALL)

    with open(cleaned_path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(content)

    return cleaned_path


def load_database(tdb_path):
    require_pycalphad()
    try:
        db = Database(tdb_path)
    except (SyntaxError, UnicodeDecodeError):
        with open(tdb_path, 'r', encoding='latin-1') as f:
            tdb_content = f.read()
        db = Database(io.StringIO(tdb_content))
    return db


def atomic_mass_lookup(tdb_path, elem_upper):
    if tdb_path:
        try:
            with open(tdb_path, 'r', encoding='utf-8', errors='replace') as f:
                for line in f:
                    line_stripped = line.strip()
                    if line_stripped.upper().startswith('ELEMENT '):
                        parts = line_stripped.split()
                        if len(parts) >= 4 and parts[1].upper() == elem_upper:
                            try:
                                m = float(parts[3])
                                if m > 0:
                                    return m
                            except ValueError:
                                pass
        except OSError:
            pass
    if elem_upper in STANDARD_MASSES:
        return STANDARD_MASSES[elem_upper]
    raise ValueError(
        f"Cannot find atomic mass for element {elem_upper}. Add a non-zero mass "
        f"to the ELEMENT line in the TDB file, or add to standard_masses."
    )


def weight_percent_to_mole_fraction(tdb_path, db, elements, weight_percents):
    for elem in elements:
        if elem.upper() not in db.elements:
            raise ValueError(f"Element {elem} not found in database")
    atomic_weights = {e.upper(): atomic_mass_lookup(tdb_path, e.upper()) for e in elements}
    moles = {}
    for elem in elements:
        wt_pct = weight_percents.get(elem, 0.0)
        wt_frac = wt_pct / 100.0
        moles[elem] = wt_frac / atomic_weights[elem.upper()]
    total_moles = sum(moles.values())
    if total_moles == 0:
        raise ValueError("Total moles cannot be zero. Check composition input.")
    return {elem: moles[elem] / total_moles for elem in elements}


def extract_stable_phases(phase_data):
    stable = []
    values = getattr(phase_data, 'values', phase_data)
    try:
        it = values.flatten() if hasattr(values, 'flatten') else values
    except Exception:
        it = values
    if hasattr(it, '__iter__') and not isinstance(it, (str, bytes)):
        for entry in it:
            s = str(entry).strip()
            if s:
                stable.append(s)
    else:
        s = str(it).strip()
        if s:
            stable.append(s)
    return stable


def composition_setup(db, tdb_path, elements_input, thermo_composition):
    regular_elements = [e for e in elements_input if e != 'VA']
    has_vacancy = 'VA' in elements_input
    elements = regular_elements + (['VA'] if has_vacancy else [])
    for e in elements:
        if e not in db.elements:
            raise ValueError(f"Element {e} not found in database. Available: {sorted(db.elements)}")
    weight_percents = {}
    others_sum = 0.0
    for elem in regular_elements[1:]:
        wt = float(thermo_composition.get(elem.upper(), thermo_composition.get(elem, 0.0)) or 0.0)
        weight_percents[elem] = wt
        others_sum += wt
    if regular_elements:
        weight_percents[regular_elements[0]] = 100.0 - others_sum
    mole_fractions = weight_percent_to_mole_fraction(tdb_path, db, regular_elements, weight_percents)
    return regular_elements, has_vacancy, elements, mole_fractions, weight_percents


def calc_point_equilibrium(db, tdb_path, temperature, pressure, elements_str, composition):
    require_pycalphad()
    temp = float(temperature)
    pressure = float(pressure)
    elements = [e.strip().upper() for e in elements_str.split(',') if e.strip()]
    if len(elements) < 2:
        raise ValueError("Need at least 2 elements")
    for e in elements:
        if e not in db.elements:
            raise ValueError(f"Element {e} not found in database. Available: {sorted(db.elements)}")
    phases = list(db.phases.keys())
    weight_percents = {}
    others_sum = 0.0
    for elem in elements[1:]:
        wt = float(composition.get(elem.upper(), composition.get(elem, 0.0)) or 0.0)
        weight_percents[elem] = wt
        others_sum += wt
    weight_percents[elements[0]] = 100.0 - others_sum
    mole_fractions = weight_percent_to_mole_fraction(tdb_path, db, elements, weight_percents)

    conditions = {v.T: temp, v.P: pressure}
    for elem in elements[:-1]:
        conditions[v.X(elem)] = mole_fractions[elem]

    result = equilibrium(db, elements, phases, conditions, output='GM')
    stable_phases = extract_stable_phases(result.Phase.squeeze())
    fractions = []
    if 'NP' in result.data_vars:
        np_values = np.atleast_1d(result.NP.squeeze().values)
        for i, phase in enumerate(stable_phases):
            if i < len(np_values):
                frac = float(np_values[i])
                if frac > 1e-10:
                    fractions.append({"phase": phase, "fraction": frac})
    gm = float(result.GM.squeeze().values)
    return {"stable_phases": stable_phases, "fractions": fractions, "gibbs_energy": gm}


def calc_stable_phases(db, tdb_path, temp_min, temp_max, pressure, elements_str, composition,
                        cancel_check=None):
    require_pycalphad()
    temp_min = float(temp_min)
    temp_max = float(temp_max)
    pressure = float(pressure)
    elements_input = [e.strip().upper() for e in elements_str.split(',') if e.strip()]
    regular_elements, has_vacancy, elements, mole_fractions, weight_percents = composition_setup(
        db, tdb_path, elements_input, composition)
    if len(regular_elements) < 2:
        raise ValueError("Need at least 2 (non-VA) elements")
    phases = list(db.phases.keys())

    temp_points = np.linspace(temp_min, temp_max, 20)
    stable_set = set()
    cancelled = False
    for temp in temp_points:
        if cancel_check and cancel_check():
            cancelled = True
            break
        conditions = {v.T: float(temp), v.P: pressure}
        for elem in regular_elements[:-1]:
            conditions[v.X(elem)] = mole_fractions[elem]
        result = equilibrium(db, elements, phases, conditions, output='GM')
        stable_set.update(extract_stable_phases(result.Phase.squeeze()))
    stable_phases_list = sorted(stable_set)

    available = []
    for phase_name, phase_obj in db.phases.items():
        phase_elements = set()
        for sublattice in phase_obj.constituents:
            for sp in sublattice:
                name = getattr(sp, 'name', str(sp))
                if name != 'VA':
                    phase_elements.add(name)
        if phase_elements and (phase_elements & set(elements)):
            available.append(phase_name)
    available.sort()

    va_hint = False
    if not has_vacancy and len(stable_phases_list) > 0:
        common_solution = {'FCC_A1', 'BCC_A2', 'HCP_A3', 'FCC_L12', 'BCC_B2'}
        if (common_solution & set(available)) or len(stable_phases_list) < 3:
            va_hint = True

    return {"stable_phases": stable_phases_list, "available_phases": available,
            "va_hint": va_hint, "cancelled": cancelled}


def calc_plot_phase_fractions(db, tdb_path, temp_min, temp_max, pressure, elements_str, composition,
                               selected_phases=None, stable_phases=None, cancel_check=None):
    require_pycalphad()
    temp_min = float(temp_min)
    temp_max = float(temp_max)
    pressure = float(pressure)
    elements_input = [e.strip().upper() for e in elements_str.split(',') if e.strip()]
    regular_elements, has_vacancy, elements, mole_fractions, weight_percents = composition_setup(
        db, tdb_path, elements_input, composition)
    if len(regular_elements) < 2:
        raise ValueError("Need at least 2 (non-VA) elements")
    phases = list(db.phases.keys())

    phase_list = selected_phases if selected_phases else (stable_phases or list(db.phases.keys()))

    temp_points = np.linspace(temp_min, temp_max, 200)
    series = {}
    cancelled = False
    for temp in temp_points:
        if cancel_check and cancel_check():
            cancelled = True
            break
        conditions = {v.T: float(temp), v.P: pressure}
        for elem in regular_elements[:-1]:
            conditions[v.X(elem)] = mole_fractions[elem]
        result = equilibrium(db, elements, phases, conditions, output='GM')
        stable = extract_stable_phases(result.Phase.squeeze())
        if 'NP' in result.data_vars:
            np_values = np.atleast_1d(result.NP.squeeze().values)
        else:
            np_values = np.atleast_1d([1.0] * len(stable))
        for i, phase in enumerate(stable):
            if phase_list and phase not in phase_list:
                continue
            if i < len(np_values):
                series.setdefault(phase, []).append([float(temp), float(np_values[i])])

    comp_str = ', '.join(f"{e}={weight_percents.get(e, 0):.2f}wt%" for e in regular_elements)
    if has_vacancy:
        comp_str += " + VA"

    return {"series": series, "composition_label": comp_str, "cancelled": cancelled}


# ---------------------------------------------------------------------------
# Batch generation (ported from _generate_batch_cases and friends). Writes
# input files / run scripts / machine files only -- never executes them.
# ---------------------------------------------------------------------------
def compute_batch_combinations(variations, combination_mode, reference_values):
    all_values = []
    param_names = []
    base_values = []
    for var in variations:
        param_names.append(var['parameter'])
        if var['type'] == 'range':
            values_list = np.arange(var['start'], var['end'] + var['step'] / 2, var['step']).tolist()
        else:
            values_list = list(var['values'])
        all_values.append(values_list)
        ref = reference_values.get(var['parameter'])
        if ref is not None:
            try:
                base_val = float(ref)
            except (TypeError, ValueError):
                base_val = values_list[0] if values_list else 0
        else:
            base_val = values_list[0] if values_list else 0
        base_values.append(base_val)

    cases = []
    if combination_mode == 'full':
        for combo in itertools.product(*all_values):
            cases.append(dict(zip(param_names, combo)))
    else:
        base_case = dict(zip(param_names, base_values))
        cases.append(base_case)
        for i, param_name in enumerate(param_names):
            for value in all_values[i]:
                if value != base_values[i]:
                    case = base_case.copy()
                    case[param_name] = value
                    cases.append(case)
    return cases


def get_element_index(elements_csv, element):
    elements = [e.strip().upper() for e in elements_csv.split(',') if e.strip()]
    try:
        return elements.index(element.upper()) + 1
    except ValueError:
        return 2


def generate_input_file_with_variations(base_content, elements_csv, case_params):
    lines = base_content.split('\n')
    modified_lines = []
    for line in lines:
        modified = line
        for param, value in case_params.items():
            if param.startswith('WP_'):
                element = param.split('_')[1]
                elem_index = get_element_index(elements_csv, element)
                pattern = f"WF{elem_index}="
                if pattern in modified and not modified.strip().startswith('!'):
                    parts = modified.split('=')
                    rest = parts[1] if len(parts) > 1 else ''
                    if '!' in rest:
                        comment = rest.split('!', 1)[1]
                        modified = f"    {pattern}{value / 100.0:.6f}  !{comment}"
                    else:
                        modified = f"    {pattern}{value / 100.0:.6f}  ! {element} concentration"
            else:
                pattern = f"{param}="
                if pattern in modified and not modified.strip().startswith('!'):
                    parts = modified.split('=')
                    rest = parts[1] if len(parts) > 1 else ''
                    if '!' in rest:
                        comment = rest.split('!', 1)[1]
                        modified = f"     {param}={value}  !{comment}"
                    else:
                        modified = f"     {param}={value}"
        modified_lines.append(modified)
    return '\n'.join(modified_lines)


def generate_machine_file_with_pool(case_dir, resource_pool, np_required):
    np_required = int(np_required)
    total_available = sum(m['max_cores'] - m['used_cores'] for m in resource_pool)
    if total_available < np_required:
        return False, f"Not enough available cores. Available: {total_available}, Required: {np_required}"
    mf_content = []
    cores_needed = np_required
    for machine in resource_pool:
        if cores_needed <= 0:
            break
        available = machine['max_cores'] - machine['used_cores']
        if available > 0:
            cores_to_allocate = min(available, cores_needed)
            mf_content.append(f"{machine['name']}:{cores_to_allocate}")
            machine['used_cores'] += cores_to_allocate
            cores_needed -= cores_to_allocate
    if cores_needed > 0:
        return False, "Resource pool exhausted"
    with open(Path(case_dir) / 'mf', 'w') as f:
        f.write('\n'.join(mf_content) + '\n')
    return True, None


def get_case_node_list(case_dir):
    mf_path = Path(case_dir) / 'mf'
    nodes = []
    try:
        with open(mf_path) as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                name = line.split(':')[0]
                if name not in nodes:
                    nodes.append(name)
    except OSError:
        pass
    return nodes


def generate_run_script(case_dir, np_value, exec_mode, tdb_file, batch_id, case_num):
    case_dir = Path(case_dir)
    main_exe = f'pfm_b{batch_id}_c{case_num:03d}.exe' if (batch_id and case_num) else 'main.exe'

    if exec_mode == "HPC":
        mpi_cmd = f'mpiexec -n {np_value} -f ./mf ./{main_exe}'
    else:
        mpi_cmd = f'mpiexec -n {np_value} ./{main_exe}'

    lines = [
        '#!/bin/bash',
        f'# Run script for {case_dir.name}',
        'date >> start_time_stamps.txt',
        '',
        '. ./setup_fabric.sh',
        '',
    ]
    if tdb_file and os.path.exists(tdb_file):
        tdb_filename = os.path.basename(tdb_file)
        lines += [
            '# Generate thermodynamic parameter file',
            f'./tdb-reader.exe --i=./AA_PFM_input.TXT --tdb=./db/{tdb_filename}',
            '',
        ]
    lines += [
        '# Run simulation -- backgrounded so this script (and whatever ran it:',
        "# a person's shell, this app's Run button, an SSH exec) returns right",
        '# away instead of blocking for the whole simulation. nohup.out/run.pid',
        '# are what the Run feature polls for log tail / is-it-still-running.',
        'rm -f run.pid',
        f'nohup {mpi_cmd} > nohup.out 2>&1 &',
        'echo $! > run.pid',
        '',
    ]
    run_path = case_dir / 'runscript.sh'
    run_path.write_text('\n'.join(lines))
    run_path.chmod(0o755)

    if tdb_file and os.path.exists(tdb_file):
        tdb_filename = os.path.basename(tdb_file)
        tdb_run_lines = [
            '#!/bin/bash',
            '# Generate thermodynamic parameter file (G_PARAMETER.DAT)',
            f'./tdb-reader.exe --i=./AA_PFM_input.TXT --tdb=./db/{tdb_filename}',
            '',
        ]
        tdb_run_path = case_dir / 'tdb_runscript.sh'
        tdb_run_path.write_text('\n'.join(tdb_run_lines))
        tdb_run_path.chmod(0o755)

    kill_lines = ['#!/bin/bash']
    if exec_mode == "HPC":
        node_list = get_case_node_list(case_dir)
        psh_target = ','.join(node_list) if node_list else 'all'
        kill_lines.append(f'psh {psh_target} "killall {main_exe}"')
    else:
        kill_lines.append(f'killall {main_exe}')
    kill_lines.append('')
    kill_path = case_dir / 'killapp.sh'
    kill_path.write_text('\n'.join(kill_lines))
    kill_path.chmod(0o755)

    # Matches the `clean_outputs.sh` the Makefile's app/hpcapp targets write
    # into a deployed case dir -- clears outputs/* so a stalled/incomplete
    # case can be re-run from scratch without a stale partial result lying
    # around, without touching the case's own input/config files.
    clean_path = case_dir / 'clean_outputs.sh'
    clean_path.write_text('#!/bin/bash\nrm -fr ./outputs/*\n')
    clean_path.chmod(0o755)


def find_mpi_executable():
    """Best-effort check for a usable mpiexec/mpirun already on PATH. This app
    deliberately never bundles or installs MPI itself -- main.exe is compiled
    (via `make` / `mpifort` or `mpiifort`) against whatever MPI implementation
    happens to be set up wherever it's built, and launching it with a
    *different* MPI implementation/version than it was linked against is a
    real source of corrupted runs (mismatched rank assignment, hangs), not
    just an inconvenience. So Run is only offered once this comes back
    available=True for whichever host will actually launch the job."""
    for name in ('mpiexec', 'mpirun'):
        path = shutil.which(name)
        if not path:
            continue
        version = None
        try:
            proc = subprocess.run([path, '--version'], capture_output=True, text=True, timeout=5)
            text = (proc.stdout or proc.stderr or '').strip()
            version = text.splitlines()[0] if text else None
        except Exception:
            pass
        return {"available": True, "path": path, "version": version}
    return {"available": False, "path": None, "version": None}


def start_case_run(case_dir):
    """Launches this case's runscript.sh. The script backgrounds the actual
    mpiexec call itself (nohup ... &, writing nohup.out/run.pid) and returns
    almost immediately, so this only blocks for the script's own synchronous
    setup (sourcing setup_fabric.sh, the tdb-reader step if present) -- not
    for the simulation. Runs identically in-process locally or via
    remote_worker.py on a remote host, same as generate_batch_cases."""
    case_dir = Path(case_dir)
    script = case_dir / 'runscript.sh'
    if not script.exists():
        return {"error": f"runscript.sh not found in {case_dir}"}
    pid_file = case_dir / 'run.pid'
    pid_file.unlink(missing_ok=True)
    (case_dir / 'nohup.out').unlink(missing_ok=True)
    try:
        subprocess.run(['bash', './runscript.sh'], cwd=case_dir, timeout=300,
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except subprocess.TimeoutExpired:
        return {"error": "runscript.sh did not hand off to the background mpiexec within 300s "
                          "(likely stuck before the nohup/& line, e.g. in the tdb-reader step)"}
    for _ in range(20):  # give the backgrounded process a moment to write its pidfile
        if pid_file.exists():
            break
        time.sleep(0.1)
    pid = None
    if pid_file.exists():
        try:
            pid = int(pid_file.read_text().strip())
        except ValueError:
            pid = None
    return {"ok": True, "pid": pid}


def case_run_status(case_dir):
    case_dir = Path(case_dir)
    pid_file = case_dir / 'run.pid'
    if not pid_file.exists():
        return {"ok": True, "state": "not_started", "pid": None}
    try:
        pid = int(pid_file.read_text().strip())
    except ValueError:
        return {"ok": True, "state": "unknown", "pid": None}
    try:
        os.kill(pid, 0)
        alive = True
    except ProcessLookupError:
        alive = False
    except PermissionError:
        alive = True  # process exists (owned by someone/something else) -- still running from our view
    return {"ok": True, "state": "running" if alive else "finished", "pid": pid}


def case_run_log_tail(case_dir, max_bytes=8000):
    case_dir = Path(case_dir)
    log_path = case_dir / 'nohup.out'
    if not log_path.exists():
        return {"ok": True, "log": "", "exists": False, "truncated": False}
    size = log_path.stat().st_size
    with log_path.open('rb') as f:
        if size > max_bytes:
            f.seek(size - max_bytes)
        data = f.read()
    return {"ok": True, "log": data.decode('utf-8', errors='replace'), "exists": True, "truncated": size > max_bytes}


def case_run_cancel(case_dir):
    case_dir = Path(case_dir)
    script = case_dir / 'killapp.sh'
    if not script.exists():
        return {"error": f"killapp.sh not found in {case_dir}"}
    subprocess.run(['bash', './killapp.sh'], cwd=case_dir, timeout=60,
                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return {"ok": True}


def case_run_cleanup(case_dir):
    """Clears outputs/* (same effect as running the case's own
    clean_outputs.sh -- see generate_run_script) plus this app's own
    run.pid/nohup.out bookkeeping, so a stalled/incomplete case goes back to
    a fresh not_started state and can be Run again. Refuses while the case
    looks like it's still actively running so this can never delete a live
    simulation's output out from under it -- Cancel first. Clears the
    directory directly (not by shelling out to clean_outputs.sh) so this
    also works for cases generated before that script was added."""
    case_dir = Path(case_dir)
    status = case_run_status(case_dir)
    if status.get('state') == 'running':
        return {"error": "This case is still running -- cancel it first."}
    cleared = 0
    outputs_dir = case_dir / 'outputs'
    if outputs_dir.exists():
        for entry in outputs_dir.iterdir():
            if entry.is_dir():
                shutil.rmtree(entry, ignore_errors=True)
            else:
                entry.unlink(missing_ok=True)
            cleared += 1
    (case_dir / 'run.pid').unlink(missing_ok=True)
    (case_dir / 'nohup.out').unlink(missing_ok=True)
    return {"ok": True, "cleared": cleared}


def copy_case_dependencies(case_dir, exe_folder, tdb_file, batch_id, case_num,
                            aniso_fname, mob_aniso_fname, nucl_steps_fnames,
                            diffusivity_fname, batch_data_files, project_root=None):
    """Returns (warnings, copied_external_files):
    - warnings: human-readable strings for anything expected but not found --
      e.g. the original desktop app (and this port, until now) copied
      main.exe/tdb-reader.exe only if found, with no error and no warning, so
      a case with a missing executable looked identical to one that generated
      fine until someone tried to actually run it.
    - copied_external_files: destination filenames of the external data files
      (anisotropy/mobility/diffusivity/nucleation-steps CSVs and any
      batch_data_files) actually copied into this case -- NOT the TDB file or
      executables, which are tracked separately."""
    case_dir = Path(case_dir)
    exe_folder = Path(exe_folder)
    warnings = []
    copied_external_files = []

    if tdb_file and os.path.exists(tdb_file):
        db_dir = case_dir / 'db'
        db_dir.mkdir(exist_ok=True)
        shutil.copy2(tdb_file, db_dir / os.path.basename(tdb_file))

    tdb_reader_src = exe_folder / 'tdb-reader.exe'
    if tdb_reader_src.exists():
        dst = case_dir / 'tdb-reader.exe'
        shutil.copy2(tdb_reader_src, dst)
        dst.chmod(0o755)
    else:
        warnings.append(f"tdb-reader.exe not found in exe_folder ({exe_folder}) -- case will be missing it")

    main_exe_src = exe_folder / 'main.exe'
    if main_exe_src.exists():
        dst = case_dir / f'pfm_b{batch_id}_c{case_num:03d}.exe'
        shutil.copy2(main_exe_src, dst)
        dst.chmod(0o755)
    else:
        warnings.append(f"main.exe not found in exe_folder ({exe_folder}) -- case will be missing it")

    if project_root:
        setup_fabric_src = Path(project_root) / 'scripts' / 'setup_fabric.sh'
        if setup_fabric_src.exists():
            shutil.copy2(setup_fabric_src, case_dir / 'setup_fabric.sh')

    ext_filenames = []
    for fn in [aniso_fname, mob_aniso_fname, diffusivity_fname]:
        if fn:
            ext_filenames.append(fn)
    ext_filenames.extend([fn for fn in (nucl_steps_fnames or []) if fn])

    for filename in ext_filenames:
        candidate = (Path(project_root) / filename) if project_root else Path(filename)
        if not candidate.exists():
            candidate = Path(filename)
        if candidate.exists():
            shutil.copy2(candidate, case_dir / os.path.basename(filename))
            copied_external_files.append(os.path.basename(filename))
        else:
            warnings.append(f"Referenced file '{filename}' not found (checked project root and current directory)")

    for path in (batch_data_files or []):
        if path and os.path.exists(path):
            shutil.copy2(path, case_dir / os.path.basename(path))
            copied_external_files.append(os.path.basename(path))
        elif path:
            warnings.append(f"External data file not found: {path}")

    return warnings, copied_external_files


def generate_batch_scripts(batch_dir, case_names):
    batch_dir = Path(batch_dir)
    run_lines = ['#!/bin/bash', '# Run all cases in batch', '']
    kill_lines = ['#!/bin/bash', '# Kill all running cases', '']
    for name in case_names:
        run_lines += [f'echo "Starting {name}..."', f'cd {name}', './runscript.sh', 'cd ..', 'sleep 2', '']
        kill_lines += [f'echo "Killing {name}..."', f'cd {name}', './killapp.sh', 'cd ..', '']
    run_path = batch_dir / 'run_all.sh'
    run_path.write_text('\n'.join(run_lines))
    run_path.chmod(0o755)
    kill_path = batch_dir / 'kill_all.sh'
    kill_path.write_text('\n'.join(kill_lines))
    kill_path.chmod(0o755)


def get_repository_info(project_root):
    info = {
        "git_available": False, "commit_hash": None, "branch": None,
        "remote_url": None, "has_uncommitted_changes": None,
        "last_commit_date": None, "last_commit_message": None,
    }
    try:
        def run(args):
            r = subprocess.run(args, cwd=project_root, capture_output=True, text=True, timeout=5)
            return r.stdout.strip() if r.returncode == 0 else None
        commit = run(['git', 'rev-parse', 'HEAD'])
        if commit is not None:
            info['git_available'] = True
            info['commit_hash'] = commit
            info['branch'] = run(['git', 'rev-parse', '--abbrev-ref', 'HEAD'])
            info['remote_url'] = run(['git', 'config', '--get', 'remote.origin.url'])
            status = run(['git', 'status', '--porcelain'])
            info['has_uncommitted_changes'] = bool(status)
            info['last_commit_date'] = run(['git', 'log', '-1', '--format=%ci'])
            info['last_commit_message'] = run(['git', 'log', '-1', '--format=%s'])
    except Exception:
        pass
    return info


def generate_batch_cases(base_dir, batch_name, base_content, elements, phases, tdb_file,
                          exec_mode, np_value, machines_text, exe_folder, anisotropy_fname,
                          mob_aniso_fname, nucl_steps_fnames, diffusivity_fname, batch_data_files,
                          variations, combination_mode, reference_values, composition_vars,
                          project_root=None):
    """The full on-disk batch generation flow -- runs identically whether
    called in-process locally or invoked (via remote_worker.py) on a remote
    host, since every path here is local to whichever machine calls this.

    Parameter names here match the JSON keys used by both the Flask API
    (app.py's worker_args dict, passed with **) and remote_worker.py's
    positional call -- keep them in sync if either call site changes."""
    if not tdb_file or not os.path.exists(tdb_file):
        raise ValueError("TDB file not set or not found")

    batch_dir = Path(base_dir) / batch_name
    batch_dir.mkdir(parents=True, exist_ok=True)

    cases = compute_batch_combinations(variations, combination_mode, reference_values)

    batch_id = batch_name.replace('batch_', '').replace('_', '')
    if len(batch_id) >= 8:
        batch_id = batch_id[-8:]

    resource_pool = None
    if exec_mode == 'HPC' and machines_text.strip():
        resource_pool = []
        for line in machines_text.splitlines():
            line = line.strip()
            if not line:
                continue
            if ':' in line:
                name, cores = line.split(':', 1)
                try:
                    max_cores = int(cores)
                except ValueError:
                    max_cores = 1
            else:
                name, max_cores = line, 1
            resource_pool.append({'name': name, 'max_cores': max_cores, 'used_cores': 0})

    generated_cases = []
    case_records = []
    all_warnings = []
    for i, case in enumerate(cases, start=1):
        case_name = f"case_{i:03d}"
        case_dir = batch_dir / case_name
        case_dir.mkdir(parents=True, exist_ok=True)
        (case_dir / 'outputs').mkdir(exist_ok=True)

        content = generate_input_file_with_variations(base_content, elements, case)
        input_file_path = case_dir / 'AA_PFM_input.TXT'
        input_file_path.write_text(content)

        case_warnings, copied_external_files = copy_case_dependencies(
            case_dir, exe_folder, tdb_file, batch_id, i,
            anisotropy_fname, mob_aniso_fname, nucl_steps_fnames,
            diffusivity_fname, batch_data_files, project_root=project_root)
        for w in case_warnings:
            if w not in all_warnings:
                all_warnings.append(w)

        allocated_nodes = []
        if exec_mode == 'HPC' and resource_pool is not None:
            ok, err = generate_machine_file_with_pool(case_dir, resource_pool, np_value)
            if not ok:
                return {"error": f"Case {case_name}: {err}", "generated_cases": generated_cases}
            # The actual nodes this case was allocated (a subset of the full
            # pool), not just the pool's full machine list -- read back from
            # the `mf` file generate_machine_file_with_pool just wrote.
            allocated_nodes = get_case_node_list(case_dir)

        generate_run_script(case_dir, np_value, exec_mode, tdb_file, batch_id, i)

        converted_params = {}
        param_descriptions = {}
        for param, value in case.items():
            if param.startswith('WP_'):
                element = param.split('_')[1]
                elem_index = get_element_index(elements, element)
                converted_params[f"WF{elem_index}"] = value
                param_descriptions[f"WF{elem_index}"] = f"Weight fraction of {element} (wt%)"
            else:
                converted_params[param] = value
                param_descriptions[param] = PARAM_DESCRIPTIONS.get(param, param)
        metadata = {
            "case_id": case_name,
            "timestamp": datetime.now().isoformat(),
            "base_elements": elements,
            "base_phases": phases,
            "parameter_variations": converted_params,
            "parameter_descriptions": param_descriptions,
            "status": "created",
        }
        (case_dir / 'metadata.json').write_text(json.dumps(metadata, indent=2))

        generated_cases.append(case_name)
        case_records.append({
            'case_name': case_name,
            'case_dir': str(case_dir),
            'input_file': str(input_file_path),
            'allocated_nodes': allocated_nodes,
            'copied_external_files': copied_external_files,
            'parameters': case,
        })

    generate_batch_scripts(batch_dir, generated_cases)

    # Everything generate_batch_cases() itself needs to reproduce this batch
    # (or for a future "load batch" feature to restore the state that
    # generated it) is recorded here -- not just a human-readable summary.
    # base_content in particular is the *unsubstituted* template (each case's
    # own AA_PFM_input.TXT already has per-case parameters baked in, so the
    # original template isn't recoverable from a case file alone).
    config = {
        'timestamp': datetime.now().isoformat(),
        'repository': get_repository_info(project_root) if project_root else {},
        'base_dir': str(base_dir),
        'batch_name': batch_name,
        'base_content': base_content,
        'base_config': {
            'elements': elements,
            'phases': phases,
            'composition': composition_vars,
            'tdb_file': tdb_file,
        },
        'execution': {
            'mode': exec_mode,
            'np': str(np_value),
            'machine_names': machines_text.split('\n') if machines_text else [],
            'exe_folder': exe_folder,
        },
        'dependencies': {
            'anisotropy_fname': anisotropy_fname,
            'mob_aniso_fname': mob_aniso_fname,
            'diffusivity_fname': diffusivity_fname,
            'nucl_steps_fnames': nucl_steps_fnames,
            'batch_data_files': batch_data_files,
        },
        'project_root': project_root,
        'combination_mode': combination_mode,
        'reference_values': reference_values,
        'variations': variations,
        'total_cases': len(cases),
        'cases': case_records,
    }
    (batch_dir / 'batch_config.json').write_text(json.dumps(config, indent=2))

    return {"ok": True, "batch_dir": str(batch_dir), "generated_cases": generated_cases,
            "total_requested": len(cases), "warnings": all_warnings}


def find_default_exe_folder(start_dir=None):
    here = Path(start_dir) if start_dir else Path.cwd()
    for candidate in [here] + list(here.parents):
        if (candidate / 'main.exe').exists() and (candidate / 'tdb-reader.exe').exists():
            return str(candidate), True
    return str(here), False


_PSH_UPTIME_RE = re.compile(
    r'^(\S+?):\s*(?:.*\bload average:\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+))?\s*$',
    re.IGNORECASE,
)


def parse_psh_uptime(output):
    """Parses `psh <nodes> uptime` output -- `psh` is an external
    parallel-shell tool this app doesn't vendor or wrap beyond this one call;
    it's assumed already installed on whatever login node the user's Remote
    session is connected to (same assumption killapp.sh's `psh <nodes>
    "killall ..."` already makes). Each responding host prints one line
    prefixed with its own name, e.g.:
        i027:  00:37:22 up 14:36,  0 users,  load average: 0.00, 0.00, 0.00
    Lines that don't match (an unreachable host's error output, a differently
    laid out uptime on some other OS) are still returned with load*=None and
    the raw line intact, rather than dropped -- so a partial cluster outage
    doesn't hide the failing host, it just can't show a number for it."""
    results = []
    for line in output.splitlines():
        line = line.rstrip()
        if not line:
            continue
        m = _PSH_UPTIME_RE.match(line)
        if m and m.group(2):
            results.append({
                "host": m.group(1),
                "load1": float(m.group(2)), "load5": float(m.group(3)), "load15": float(m.group(4)),
                "raw": line,
            })
        else:
            host = line.split(':', 1)[0].strip() if ':' in line else None
            results.append({"host": host, "load1": None, "load5": None, "load15": None, "raw": line})
    # Natural sort (i2 before i14, not "i14" before "i2") so ascending order
    # matches what someone reading the node names would expect -- psh itself
    # returns lines in whatever order its hosts happened to respond, not
    # sorted (e.g. the sample output that shaped this parser came back as
    # i027, i014, i017).
    results.sort(key=lambda r: _natural_sort_key(r['host'] or r['raw']))
    return results


def _natural_sort_key(name):
    return [int(chunk) if chunk.isdigit() else chunk.lower() for chunk in re.split(r'(\d+)', name)]


