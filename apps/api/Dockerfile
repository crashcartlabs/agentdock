FROM node:20-alpine
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml tsconfig.base.json .npmrc ./
COPY packages ./packages
COPY apps/api ./apps/api
RUN pnpm install --filter @agentdock/api... --frozen-lockfile=false
EXPOSE 4000
CMD ["pnpm", "--filter", "@agentdock/api", "dev"]
