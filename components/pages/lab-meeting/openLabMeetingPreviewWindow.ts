/** Open synchronously during the user gesture so the browser can create a presentation window.
 * The initial same-origin blank window inherits the tab session. Detach its opener before
 * loading the protected route; no credentials are put in a URL or persistent storage.
 */
export function openLabMeetingPreviewWindow(fileId: string): boolean {
  const previewWindow = window.open('about:blank', '_blank', 'popup,width=1280,height=800');
  if (!previewWindow) return false;
  try {
    previewWindow.opener = null;
    previewWindow.location.replace(`/lab-meeting/preview/${encodeURIComponent(fileId)}`);
    return true;
  } catch {
    previewWindow.close();
    return false;
  }
}
