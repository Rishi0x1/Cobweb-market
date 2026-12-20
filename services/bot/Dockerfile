# Microsoft's official Playwright image: Ubuntu with Node.js, Chromium and
# every system library Chromium needs already installed. The version must
# match playwright-core in package.json, or it won't find its browser.
FROM mcr.microsoft.com/playwright:v1.66.1-noble

ENV NODE_ENV=production

WORKDIR /bot

COPY package.json package-lock.json ./
# --ignore-scripts: playwright-core needs no install commands, because this
# image already contains the browser.
RUN npm ci --omit=dev --ignore-scripts

COPY server.js ./

# pwuser is the non-root user the Playwright image provides. A browser that
# opens pages full of players' scripts is exactly the thing to keep away from root.
USER pwuser

EXPOSE 4000

CMD ["node", "server.js"]
