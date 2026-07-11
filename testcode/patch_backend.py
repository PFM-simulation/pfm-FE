"""
Fix pipeline_orchestrator.py on spark-0065.

Problems found:
1. create_session(..., live=True) fails because `live` is not a valid parameter
2. get_latest_frame() doesn't exist on TrameClient
3. viewer_url is never sent to frontend during 'running' state
4. _create_visualization is still called after completion (duplicate)

Fix: Use _create_visualization() which works correctly, and include
viewer_url in every SSE progress update.
"""
import os
import paramiko

HOSTNAME = "210.121.155.249"
USERNAME = "intelligent04"
PASSWORD = os.environ.get("PFM_TEST_PASSWORD")
if not PASSWORD:
    raise RuntimeError("PFM_TEST_PASSWORD must be set before running this script.")
FILEPATH = "/home/intelligent04/server/PFMSimulationLLMServer/src/tools/pipeline_orchestrator.py"

def main():
    print("Connecting to spark-0065...")
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOSTNAME, username=USERNAME, password=PASSWORD, timeout=15,
                   look_for_keys=False, allow_agent=False)
    print("Connected!")

    # Read file
    sftp = client.open_sftp()
    with sftp.open(FILEPATH, 'r') as f:
        lines = f.read().decode('utf-8').split('\n')

    print(f"Read {len(lines)} lines")

    # Find key line numbers
    monitor_start = None
    monitor_end = None
    viz_check_line = None

    for i, line in enumerate(lines):
        if 'async def _monitor_progress(' in line:
            monitor_start = i
        if monitor_start and i > monitor_start and 'async def _create_visualization(' in line:
            monitor_end = i
            break
        if 'if auto_visualize and result.simulation_status == "completed":' in line:
            viz_check_line = i

    print(f"_monitor_progress: lines {monitor_start+1} to {monitor_end}")
    print(f"viz_check: line {viz_check_line+1}")

    if not monitor_start or not monitor_end:
        print("FATAL: Cannot find _monitor_progress method boundaries")
        client.close()
        return

    # ========================================================================
    # Build new _monitor_progress method
    # ========================================================================
    new_monitor = '''    async def _monitor_progress(
        self,
        result: PipelineResult,
        poll_interval: float,
        timeout: float,
        callback: Optional[Callable],
    ):
        """Monitor simulation progress with early visualization creation."""
        if not result.simulation_id:
            return

        start_time = asyncio.get_event_loop().time()
        early_viz_created = False  # Track if we created visualization early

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
                # so users can see live visualization within ~1 minute
                if (not early_viz_created
                    and sim_info.state == "running"
                    and sim_info.progress is not None
                    and float(sim_info.progress) > 0.005):
                    early_viz_created = True
                    try:
                        logger.info(
                            f"Pipeline {result.pipeline_id}: Creating early visualization "
                            f"for running simulation {result.simulation_id}"
                        )
                        await self._create_visualization(result)
                        if result.viewer_url:
                            result.add_event(
                                "visualizing",
                                f"Live visualization started: {result.viewer_url}",
                                {
                                    "viewer_url": result.viewer_url,
                                    "visualization_session_id": result.visualization_session_id,
                                }
                            )
                            logger.info(
                                f"Pipeline {result.pipeline_id}: "
                                f"Early visualization ready at {result.viewer_url}"
                            )
                        else:
                            logger.warning(
                                f"Pipeline {result.pipeline_id}: "
                                f"Early visualization created but no viewer_url returned"
                            )
                    except Exception as e:
                        logger.warning(
                            f"Pipeline {result.pipeline_id}: "
                            f"Early visualization failed (will retry at completion): {e}"
                        )
                # === END EARLY VISUALIZATION ===

                # Build update data with all available info
                update_data = {"progress": sim_info.progress}
                if sim_info.current_timestep is not None:
                    update_data["current_timestep"] = sim_info.current_timestep
                if sim_info.total_timesteps is not None:
                    update_data["total_timesteps"] = sim_info.total_timesteps
                # Include viewer_url in EVERY progress update so frontend can display it
                if result.viewer_url:
                    update_data["viewer_url"] = result.viewer_url
                    update_data["visualization_session_id"] = result.visualization_session_id
                if result.websocket_url:
                    update_data["websocket_url"] = result.websocket_url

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

            await asyncio.sleep(poll_interval)

'''

    # Replace _monitor_progress method
    new_lines = lines[:monitor_start] + new_monitor.split('\n') + lines[monitor_end:]

    # ========================================================================
    # PATCH 2: Skip visualization if already created during monitoring
    # ========================================================================
    # Re-find the line in new_lines
    for i, line in enumerate(new_lines):
        if 'if auto_visualize and result.simulation_status == "completed":' in line:
            if 'not result.visualization_session_id' not in line:
                new_lines[i] = line.replace(
                    'if auto_visualize and result.simulation_status == "completed":',
                    'if auto_visualize and result.simulation_status == "completed" and not result.visualization_session_id:'
                )
                print(f"PATCH 2: Updated visualization check at line {i+1}")
            break

    # Write patched file
    new_content = '\n'.join(new_lines)
    with sftp.open(FILEPATH, 'w') as f:
        f.write(new_content)

    print(f"WRITTEN: {len(new_lines)} lines")

    # Verify
    with sftp.open(FILEPATH, 'r') as f:
        verify = f.read().decode('utf-8')

    if 'early_viz_created' in verify:
        print("VERIFIED: early_viz_created found in patched file")
    else:
        print("ERROR: Verification failed!")

    if 'not result.visualization_session_id' in verify:
        print("VERIFIED: visualization skip check found")
    else:
        print("WARNING: visualization skip check not found")

    sftp.close()
    client.close()
    print("\nDone! pipeline_orchestrator.py has been patched successfully!")

if __name__ == "__main__":
    main()
