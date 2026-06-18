FROM node:20-alpine
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml tsconfig.base.json .npmrc ./
COPY packages ./packages
COPY apps/web ./apps/web
RUN pnpm install --filter @agentdock/web... --frozen-lockfile=false
EXPOSE 3000
CMD ["pnpm", "--filter", "@agentdock/web", "dev"]
