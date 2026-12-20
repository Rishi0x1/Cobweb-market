# The fake internal services for the SSRF challenge. They use only Node's
# built-in modules, so there's nothing to install.
FROM node:24-slim

ENV NODE_ENV=production

WORKDIR /lab

COPY server.js ./
COPY public ./public

# The official Node image provides a non-root user called "node".
USER node

EXPOSE 4100 4101

CMD ["node", "server.js"]
