FROM node:24.14.1-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --global @anthropic-ai/claude-code@2.1.296 @openai/codex@0.160.0 \
    && npm cache clean --force \
    && usermod --login agent --home /home/agent node \
    && groupmod --new-name agent node \
    && mkdir -p /home/agent /work \
    && chown agent:agent /home/agent /work

ENV HOME=/home/agent
USER 1000:1000
WORKDIR /work
