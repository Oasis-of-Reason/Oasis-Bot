
export function writeLog(message: string): void {
  // Let the process supervisor/Docker handle persistence and rotation.
  console.log(`[${new Date().toISOString()}] ${message}`);
}
