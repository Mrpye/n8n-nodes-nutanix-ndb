FROM n8nio/n8n:latest

ENV N8N_CUSTOM_EXTENSIONS=/opt/n8n-custom
ENV NODE_PATH=/usr/local/lib/node_modules/n8n/node_modules
#ENV N8N_EDITOR_BASE_URL=http://localhost:5678/
#ENV N8N_LISTEN_ADDRESS=localhost
ENV GENERIC_TIMEZONE=Europe/London
ENV TZ=Europe/London
ENV N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS=true
#ENV WEBHOOK_URL=http://localhost:5678/webhook/
COPY --chown=node:node dist/ /opt/n8n-custom/
USER node