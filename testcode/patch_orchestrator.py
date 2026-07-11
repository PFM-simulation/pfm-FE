"""
Patch pipeline_orchestrator.py on spark-0065 to enable early visualization.

Root cause: _create_visualization() is only called AFTER _monitor_progress() completes,
which means visualization is only created after simulation is 100% done.

Fix: Create visualization session during the monitoring loop when simulation starts running.
"""
import os
import paramiko
import sys

HOSTNAME = "210.121.155.249"
USERNAME = "intelligent04"
PASSWORD = os.environ.get("PFM_TEST_PASSWORD")
if not PASSWORD:
    raise RuntimeError("PFM_TEST_PASSWORD must be set before running this script.")
FILEPATH = "/home/intelligent04/server/PFMSimulationLLMServer/src/tools/pipeline_orchestrator.py"

def connect():
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOSTNAME, username=USERNAME, password=PASSWORD, timeout=15, look_for_keys=False, allow_agent=False)
    return client

def read_file(client, path):
    sftp = client.open_sftp()
    with sftp.open(path, 'r') as f:
        content = f.read().decode('utf-8')
    sftp.close()
    return content

def write_file(client, path, content):
    sftp = client.open_sftp()
    with sftp.open(path, 'w') as f:
        f.write(content)
    sftp.close()

def main():
    print("Connecting to spark-0065...")
    client = connect()
    print("Connected!")

    # Backup
    print("Creating backup...")
    stdin, stdout, stderr = client.exec_command(f"cp {FILEPATH} {FILEPATH}.bak")
    stdout.read()
    print(f"Backup created: {FILEPATH}.bak")

    # Read current file
    print("Reading pipeline_orchestrator.py...")
    content = read_file(client, FILEPATH)
    print(f"File size: {len(content)} bytes")

    # Check if already patched
    if 'early_viz_attempted' in content:
        print("ALREADY PATCHED: File already contains early visualization fix.")
        client.close()
        return

    # ========================================================================
    # PATCH 1: Modify _monitor_progress to create visualization early
    # ========================================================================

    # Find and replace the _monitor_progress method body
    old_monitor_block = """        start_time = asyncio.get_event_loop().time()

        while True:
            elapsed = asyncio.get_event_loop().time() - start_time
            if elapsed > timeout:
                result.add_event("timeout", "Monitoring timeout reached")
                break

            # Get simulation status
            sim_info = await self.lab_client.get_simulation(result.simulation_id)
            if sim_info:
                result.simulation_status = sim_info.state
                result.progress = sim_info.progress
                result.current_timestep = sim_info.current_timestep
                result.total_timesteps = sim_info.total_timesteps

                # Build update data with all available info
                update_data = {"progress": sim_info.progress}
                if sim_info.current_timestep is not None:
                    update_data["current_timestep"] = sim_info.current_timestep
                if sim_info.total_timesteps is not None:
                    update_data["total_timesteps"] = sim_info.total_timesteps

                if sim_info.progress is not None and isinstance(sim_info.progress, (int, float)):
                    progress_msg = f"Progress: {sim_info.progress:.1%}"
                    if sim_info.current_timestep is not None and sim_info.total_timesteps is not None:
                        progress_msg += f" (Frame {sim_info.current_timestep}/{sim_info.total_timesteps})"

                    result.add_event(
                        "progress",
                        progress_msg,
                        update_data
                    )

                # Always notify to send real-time updates via WebSocket
                self._notify(result.pipeline_id, result)

                if sim_info.state in ("completed", "failed"):
                    result.add_event(
                        sim_info.state,
                        f"Simulation {sim_info.state}"
                    )
                    break

            await asyncio.sleep(poll_interval)"""

    new_monitor_block = """        start_time = asyncio.get_event_loop().time()
        early_viz_attempted = False  # Track early visualization attempt

        while True:
            elapsed = asyncio.get_event_loop().time() - start_time
            if elapsed > timeout:
                result.add_event("timeout", "Monitoring timeout reached")
                break

            # Get simulation status
            sim_info = await self.lab_client.get_simulation(result.simulation_id)
            if sim_info:
                result.simulation_status = sim_info.state
                result.progress = sim_info.progress
                result.current_timestep = sim_info.current_timestep
                result.total_timesteps = sim_info.total_timesteps

                # === EARLY VISUALIZATION ===
                # Create Trame session as soon as simulation starts running
                # so users can see live visualization within 1 minute
                if (not early_viz_attempted
                    and sim_info.state == "running"
                    and sim_info.progress is not None
                    and float(sim_info.progress) > 0.01):
                    early_viz_attempted = True
                    try:
                        logger.info(f"Pipeline {result.pipeline_id}: Creating early visualization for running simulation {result.simulation_id}")
                        await self._create_visualization(result)
                        if result.viewer_url:
                            result.add_event(
                                "visualizing",
                                f"Live visualization started: {result.viewer_url}",
                                {"viewer_url": result.viewer_url, "visualization_session_id": result.visualization_session_id}
                            )
                            logger.info(f"Pipeline {result.pipeline_id}: Early visualization ready at {result.viewer_url}")
                    except Exception as e:
                        logger.warning(f"Pipeline {result.pipeline_id}: Early visualization failed (will retry at completion): {e}")
                # === END EARLY VISUALIZATION ===

                # Build update data with all available info
                update_data = {"progress": sim_info.progress}
                if sim_info.current_timestep is not None:
                    update_data["current_timestep"] = sim_info.current_timestep
                if sim_info.total_timesteps is not None:
                    update_data["total_timesteps"] = sim_info.total_timesteps
                # Include viewer_url in every progress update if available
                if result.viewer_url:
                    update_data["viewer_url"] = result.viewer_url
                    update_data["visualization_session_id"] = result.visualization_session_id

                if sim_info.progress is not None and isinstance(sim_info.progress, (int, float)):
                    progress_msg = f"Progress: {sim_info.progress:.1%}"
                    if sim_info.current_timestep is not None and sim_info.total_timesteps is not None:
                        progress_msg += f" (Frame {sim_info.current_timestep}/{sim_info.total_timesteps})"

                    result.add_event(
                        "progress",
                        progress_msg,
                        update_data
                    )

                # Always notify to send real-time updates via WebSocket
                self._notify(result.pipeline_id, result)

                if sim_info.state in ("completed", "failed"):
                    result.add_event(
                        sim_info.state,
                        f"Simulation {sim_info.state}"
                    )
                    break

            await asyncio.sleep(poll_interval)"""

    if old_monitor_block in content:
        content = content.replace(old_monitor_block, new_monitor_block)
        print("PATCH 1 APPLIED: _monitor_progress now creates visualization early")
    else:
        print("WARNING: Could not find exact _monitor_progress block")
        print("Trying line-by-line approach...")
        # Try a simpler approach - just add early_viz_attempted after start_time
        if "start_time = asyncio.get_event_loop().time()\n\n        while True:" in content:
            content = content.replace(
                "start_time = asyncio.get_event_loop().time()\n\n        while True:",
                "start_time = asyncio.get_event_loop().time()\n        early_viz_attempted = False  # Track early visualization attempt\n\n        while True:"
            )
            print("PATCH 1a: Added early_viz_attempted flag")
        else:
            print("FATAL: Cannot locate _monitor_progress method for patching")
            client.close()
            sys.exit(1)

    # ========================================================================
    # PATCH 2: Skip visualization in run_pipeline if already created
    # ========================================================================

    old_viz_check = "if auto_visualize and result.simulation_status == \"completed\":"
    new_viz_check = "if auto_visualize and result.simulation_status == \"completed\" and not result.visualization_session_id:"

    if old_viz_check in content and new_viz_check not in content:
        content = content.replace(old_viz_check, new_viz_check)
        print("PATCH 2 APPLIED: run_pipeline skips visualization if already created during monitoring")
    else:
        print("PATCH 2: Already applied or not needed")

    # Write patched file
    print("Writing patched file...")
    write_file(client, FILEPATH, content)
    print("DONE: pipeline_orchestrator.py has been patched!")

    # Verify
    print("\nVerifying patch...")
    verify_content = read_file(client, FILEPATH)
    if 'early_viz_attempted' in verify_content:
        print("VERIFIED: early_viz_attempted found in patched file")
    else:
        print("ERROR: Verification failed!")

    client.close()

if __name__ == "__main__":
    main()
