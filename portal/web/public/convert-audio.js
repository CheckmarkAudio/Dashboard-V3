// One job per worker. Termination cancels conversion and frees the virtual filesystem.
self.onmessage = async ({ data }) => {
  try {
    importScripts('./codec/core.js')
    const response = await fetch('./codec/core.bin')
    if (!response.ok) throw Error()
    const wasmBinary = await new Response(
      response.body.pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer()
    const ff = await createFFmpegCore({ wasmBinary })
    let last = -1
    ff.setProgress(({ progress }) => {
      const percent = Math.max(0, Math.min(99, Math.floor(progress * 100)))
      if (percent > last) self.postMessage({ progress: (last = percent) })
    })
    ff.setTimeout(300000)
    const { args, input, output } = data
    ff.FS.writeFile('source', new Uint8Array(input))
    const code = ff.exec(
      '-v',
      'error',
      '-xerror',
      '-protocol_whitelist',
      'file',
      '-i',
      'source',
      '-map',
      '0:a:0',
      '-vn',
      '-sn',
      '-dn',
      '-map_metadata',
      '0',
      ...args,
      output,
    )
    if (code !== 0) throw Error()
    const file = ff.FS.readFile(output)
    if (!file.byteLength) throw Error()
    self.postMessage({ file }, [file.buffer])
  } catch {
    self.postMessage({ error: 'Conversion failed. Try another format or a smaller audio file.' })
  }
}
