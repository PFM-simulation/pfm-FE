#!/usr/bin/env python3
"""
Standalone CLI dispatcher deployed (via SFTP, alongside pfm_core.py) onto a
remote host so the SAME pycalphad / batch-generation logic used locally can
run there instead -- e.g. on an HPC node that already has pycalphad installed
but is only reachable through a jump host.

Contract: a single JSON request object is read from stdin --
    {"op": "<name>", "args": {...}}
-- and a single JSON response object is written to stdout --
    {"ok": true, ...}  or  {"error": "..."}
Each invocation is a fresh, stateless process (no daemon): ops that need a
pycalphad Database reload it from disk every time. This keeps the remote side
simple and robust to a dropped SSH connection between calls, at the cost of
re-parsing the TDB file per request.

Cancellation: long-running ops accept `cancel_flag_path` in args and poll for
that file's existence between equilibrium() calls, since a second SSH channel
(not this process) is what creates the flag file when the user clicks Cancel.
"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pfm_core  # noqa: E402


def op_ping(args):
    return {"ok": True, "pycalphad": pfm_core.PYCALPHAD_AVAILABLE, "python": sys.version}


def op_clean_tdb(args):
    cleaned = pfm_core.clean_tdb_file(args['tdb_path'])
    return {"ok": True, "cleaned_path": cleaned, "filename": os.path.basename(cleaned)}


def op_load_tdb(args):
    db = pfm_core.load_database(args['tdb_path'])
    return {"ok": True, "filename": os.path.basename(args['tdb_path']),
            "elements": sorted(db.elements), "phases": sorted(db.phases.keys())}


def _cancel_check_for(args):
    flag_path = args.get('cancel_flag_path')
    if not flag_path:
        return None
    return lambda: os.path.exists(flag_path)


def op_point_equilibrium(args):
    db = pfm_core.load_database(args['tdb_path'])
    result = pfm_core.calc_point_equilibrium(
        db, args['tdb_path'], args['temperature'], args['pressure'],
        args['elements'], args.get('composition', {}))
    result['ok'] = True
    return result


def op_stable_phases(args):
    db = pfm_core.load_database(args['tdb_path'])
    result = pfm_core.calc_stable_phases(
        db, args['tdb_path'], args['temp_min'], args['temp_max'], args['pressure'],
        args['elements'], args.get('composition', {}), cancel_check=_cancel_check_for(args))
    result['ok'] = True
    return result


def op_plot_phase_fractions(args):
    db = pfm_core.load_database(args['tdb_path'])
    result = pfm_core.calc_plot_phase_fractions(
        db, args['tdb_path'], args['temp_min'], args['temp_max'], args['pressure'],
        args['elements'], args.get('composition', {}),
        selected_phases=args.get('selected_phases'), stable_phases=args.get('stable_phases'),
        cancel_check=_cancel_check_for(args))
    result['ok'] = True
    return result


def op_batch_generate(args):
    result = pfm_core.generate_batch_cases(
        args['base_dir'], args['batch_name'], args['base_content'], args['elements'],
        args.get('phases', ''), args['tdb_file'], args.get('exec_mode', 'Local'),
        int(args.get('np_value', 1)), args.get('machines_text', ''), args['exe_folder'],
        args.get('anisotropy_fname'), args.get('mob_aniso_fname'),
        args.get('nucl_steps_fnames', []), args.get('diffusivity_fname'),
        args.get('batch_data_files', []), args.get('variations', []),
        args.get('combination_mode', 'full'), args.get('reference_values', {}),
        args.get('composition_vars', {}), project_root=args.get('project_root'))
    return result


def op_default_exe_folder(args):
    folder, found = pfm_core.find_default_exe_folder(args.get('start_dir'))
    return {"ok": True, "folder": folder, "found": found}


def op_check_mpi(args):
    result = pfm_core.find_mpi_executable()
    result['ok'] = True
    return result


def op_start_run(args):
    return pfm_core.start_case_run(args['case_dir'])


def op_run_status(args):
    return pfm_core.case_run_status(args['case_dir'])


def op_run_log(args):
    return pfm_core.case_run_log_tail(args['case_dir'], max_bytes=args.get('max_bytes', 8000))


def op_run_cancel(args):
    return pfm_core.case_run_cancel(args['case_dir'])


def op_run_cleanup(args):
    return pfm_core.case_run_cleanup(args['case_dir'])


OPS = {
    'ping': op_ping,
    'clean_tdb': op_clean_tdb,
    'load_tdb': op_load_tdb,
    'point_equilibrium': op_point_equilibrium,
    'stable_phases': op_stable_phases,
    'plot_phase_fractions': op_plot_phase_fractions,
    'batch_generate': op_batch_generate,
    'default_exe_folder': op_default_exe_folder,
    'check_mpi': op_check_mpi,
    'start_run': op_start_run,
    'run_status': op_run_status,
    'run_log': op_run_log,
    'run_cancel': op_run_cancel,
    'run_cleanup': op_run_cleanup,
}


def main():
    try:
        request = json.loads(sys.stdin.read())
        op = request.get('op')
        args = request.get('args', {})
        if op not in OPS:
            print(json.dumps({"error": f"Unknown op: {op}"}))
            return
        result = OPS[op](args)
        print(json.dumps(result))
    except Exception as e:
        import traceback
        traceback.print_exc(file=sys.stderr)
        print(json.dumps({"error": str(e)}))


if __name__ == '__main__':
    main()
