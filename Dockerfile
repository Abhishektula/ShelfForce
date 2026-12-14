FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node backend/os/ backend/os/
COPY --chown=node:node frontend/os/ frontend/os/
COPY --chown=node:node db/migrations/0100_os.sql db/migrations/0100_os.sql
COPY --chown=node:node scripts/ scripts/
RUN mkdir -p /data && chown node:node /data
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 OS_DATABASE=/data/shelfforce-os.sqlite
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","backend/os/server.js"]
