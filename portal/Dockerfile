# Private scheduled job. Mount maintained ClamAV signatures read-only.
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates clamav file ffmpeg && apt-get clean
WORKDIR /opt/checkmark
COPY --chmod=0444 process.mjs dropbox.mjs worker.mjs ./
USER node
CMD ["node", "process.mjs"]
