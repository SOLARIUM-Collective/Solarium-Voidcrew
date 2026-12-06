export async function downloadFile(url: string, file: string): Promise<void> {
  let destination = new URL(url);
  for (let redirects = 0; redirects < 5; redirects++) {
    if (destination.protocol !== 'https:') {
      throw new Error('Artifact downloads require HTTPS.');
    }
    const response = await fetch(destination, { redirect: 'manual' });
    const location = response.headers.get('location');
    if (location && response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      destination = new URL(location, destination);
      continue;
    }
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel();
      throw new Error(`Artifact download failed with HTTP ${response.status}.`);
    }
    await Bun.write(file, await response.arrayBuffer());
    return;
  }
  throw new Error('Artifact download exceeded the redirect limit.');
}
