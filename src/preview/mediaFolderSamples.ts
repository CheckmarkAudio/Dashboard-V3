import type { MediaFolderEntry } from '../lib/mediaFolders'
import { sampleArtwork } from './mediaSamples'

// Sample-mode only (local ?sample=1 or isolated preview builds).
// Folder names mirror the real /Apps/CHECKMARK MEDIA layout. The Social
// Media Drafts contents are MOCK drafts: the real Ready to Post and
// Posted folders were empty when this preview was built.

const svg = (label: string, bg: string, fg: string, w = 1080, h = 1350) =>
  'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${bg}"/><circle cx="${w / 2}" cy="${h * 0.42}" r="${w * 0.28}" fill="none" stroke="${fg}" stroke-width="6"/><text x="${w / 2}" y="${h * 0.8}" text-anchor="middle" fill="${fg}" font-family="Georgia" font-size="${w * 0.07}">${label}</text><text x="${w / 2}" y="${h * 0.86}" text-anchor="middle" fill="${fg}" font-family="sans-serif" font-size="${w * 0.028}">MOCK SAMPLE</text></svg>`)

const folder = (path: string, modified: string): MediaFolderEntry => ({ kind: 'folder', id: null, name: path.split('/').pop()!, path, size: null, modified })
const file = (path: string, size: number, modified: string): MediaFolderEntry => ({ kind: 'file', id: 'id:sample' + path.replace(/[^a-z0-9]/gi, ''), name: path.split('/').pop()!, path, size, modified })

const tree: Record<string, MediaFolderEntry[]> = {
  '': [
    folder('/Bridget Reinhard', '2026-05-14T19:06:01Z'),
    folder('/Richard Baca', '2026-05-23T21:05:32Z'),
    folder('/Tony Rivera', '2026-06-01T18:00:00Z'),
    folder('/Social Media Drafts', '2026-12-16T20:00:00Z'),
    folder('/Checkmark Admin', '2026-06-10T18:00:00Z'),
  ],
  '/bridget reinhard': [file('/Bridget Reinhard/2026-05-14T19-06-00_bridget-reinhard_piano cat.gif', 720222, '2026-05-14T19:06:01Z')],
  '/richard baca': [
    file('/Richard Baca/2026-05-26T21-11-27_richard-baca_Sweet guitar.mov', 77207987, '2026-05-26T21:11:28Z'),
    file('/Richard Baca/2026-05-27T19-11-01_richard-baca_BDMV7.mov', 52788123, '2026-05-27T19:11:03Z'),
    file('/Richard Baca/2026-05-27T19-15-38_richard-baca__DSC2785.ARW', 13041664, '2026-05-27T19:15:39Z'),
    file('/Richard Baca/2026-06-05T19-01-13_richard-baca_Sampling 3.mov', 36459572, '2026-06-05T19:01:14Z'),
  ],
  '/tony rivera': [
    file('/Tony Rivera/2026-06-02T17-20-11_tony-rivera_Vocal booth.mov', 41220010, '2026-06-02T17:20:12Z'),
    file('/Tony Rivera/2026-06-02T17-24-50_tony-rivera__DSC3011.ARW', 12880000, '2026-06-02T17:24:51Z'),
  ],
  '/checkmark admin': [
    file('/Checkmark Admin/2026-06-11T15-02-00_checkmark-admin_Studio A wide.jpg', 4820112, '2026-06-11T15:02:01Z'),
    file('/Checkmark Admin/2026-06-12T11-40-00_checkmark-admin_Console detail.jpg', 3910221, '2026-06-12T11:40:01Z'),
  ],
  '/social media drafts': [
    folder('/Social Media Drafts/Ready to Post', '2026-12-16T20:00:00Z'),
    folder('/Social Media Drafts/Posted', '2026-12-16T20:00:00Z'),
  ],
  '/social media drafts/ready to post': [
    folder('/Social Media Drafts/Ready to Post/2026-12-18 Tonight Session Reel', '2026-12-15T22:10:00Z'),
    file('/Social Media Drafts/Ready to Post/2026-12-17 Studio A Tour.jpg', 2410220, '2026-12-15T21:02:00Z'),
    file('/Social Media Drafts/Ready to Post/2026-12-17 Studio A Tour - caption.txt', 412, '2026-12-15T21:02:10Z'),
  ],
  '/social media drafts/ready to post/2026-12-18 tonight session reel': [
    file('/Social Media Drafts/Ready to Post/2026-12-18 Tonight Session Reel/cover.jpg', 1820110, '2026-12-15T22:09:00Z'),
    file('/Social Media Drafts/Ready to Post/2026-12-18 Tonight Session Reel/reel.mp4', 28400112, '2026-12-15T22:09:30Z'),
    file('/Social Media Drafts/Ready to Post/2026-12-18 Tonight Session Reel/caption.txt', 388, '2026-12-15T22:10:00Z'),
  ],
  '/social media drafts/posted': [
    file('/Social Media Drafts/Posted/2026-12-12 After Hours Cover.png', 1620440, '2026-12-12T19:30:00Z'),
    file('/Social Media Drafts/Posted/2026-12-12 After Hours Cover - caption.txt', 350, '2026-12-12T19:30:05Z'),
  ],
}

const captions: Record<string, string> = {
  '/social media drafts/ready to post/2026-12-17 studio a tour - caption.txt':
    'Step inside Studio A at Checkmark Audio. 🎛️\n\nFrom the console to the live room, every detail is set up so your record sounds like you.\n\nBook a session: checkmarkaudio.com\n\n#CheckmarkAudio #AlbuquerqueMusic #RecordingStudio #StudioA',
  '/social media drafts/ready to post/2026-12-18 tonight session reel/caption.txt':
    'Checkmark Tonight is back. ✨\n\nOur free Artist Promotion Series puts local artists in the room and on the feed. Watch the latest session and tag an artist who should be next.\n\n#CheckmarkTonight #CheckmarkAudio #ABQArtists',
  '/social media drafts/posted/2026-12-12 after hours cover - caption.txt':
    'After Hours. 🌙\n\nNew cover art from a recent Checkmark Audio session. Thank you to everyone who came through this week.\n\n#CheckmarkAudio #AfterHours #NewMusic',
}

const links: Record<string, string> = {
  '/bridget reinhard/2026-05-14t19-06-00_bridget-reinhard_piano cat.gif': svg('Piano cat', '#29251e', '#c99a52', 800, 800),
  '/checkmark admin/2026-06-11t15-02-00_checkmark-admin_studio a wide.jpg': svg('Studio A', '#1d1b18', '#d8b477', 1600, 1000),
  '/checkmark admin/2026-06-12t11-40-00_checkmark-admin_console detail.jpg': svg('Console', '#23201b', '#c99a52', 1600, 1000),
  '/social media drafts/ready to post/2026-12-17 studio a tour.jpg': svg('Studio A Tour', '#1b1916', '#e0bd80'),
  '/social media drafts/ready to post/2026-12-18 tonight session reel/cover.jpg': svg('Checkmark Tonight', '#20160f', '#e8c98f'),
  '/social media drafts/posted/2026-12-12 after hours cover.png': sampleArtwork,
}

const wait = () => new Promise(resolve => setTimeout(resolve, 120))

export async function sampleListMediaFolder(path: string): Promise<MediaFolderEntry[]> {
  await wait()
  return [...(tree[path.toLowerCase()] ?? [])]
}

export async function sampleMediaFileLink(entry: MediaFolderEntry): Promise<string | null> {
  await wait()
  return links[entry.path.toLowerCase()] ?? null
}

export async function sampleReadMediaText(entry: MediaFolderEntry): Promise<{ text: string; truncated: boolean }> {
  await wait()
  const text = captions[entry.path.toLowerCase()]
  if (text === undefined) throw new Error('Sample caption not found')
  return { text, truncated: false }
}
