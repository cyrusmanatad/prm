# Build on the workstation/CI; transfer both resulting images to the VPS.
FROM node:24-bookworm-slim@sha256:a5f4366e834695d5f363b920c104953a535d3a9864d1bdf74566a0ebe01daee5 AS frontend
WORKDIR /build
COPY package.json package-lock.json vite.config.ts tsconfig.json ./
COPY resources ./resources
RUN npm ci --ignore-scripts --no-audit --no-fund && npm run build
FROM composer:2@sha256:af98f42dfff7c68ba8d53c2164fd9fde1087b7d449514baa38c418b1f6bc4bac AS composer
FROM php:8.5-fpm-bookworm@sha256:eec275cd99580e0a6e103dd343a7c160c86917003f6b9bba2d4c75d82419c683 AS app
COPY docker/install-redis.sh /usr/local/bin/weavdash-install-redis
# GD (JPEG and PNG) re-encodes media kit portfolio images before storage (D48).
RUN apt-get update && apt-get install -y --no-install-recommends curl libpq-dev unzip libjpeg62-turbo-dev libpng-dev \
    && docker-php-ext-configure gd --with-jpeg \
    && docker-php-ext-install -j2 pdo_pgsql pcntl gd \
    && sh /usr/local/bin/weavdash-install-redis \
    && rm -rf /var/lib/apt/lists/*
COPY --from=composer /usr/bin/composer /usr/local/bin/composer
WORKDIR /var/www/html
COPY composer.json composer.lock ./
# Package downloads occasionally fail with a transient 5xx from GitHub; retry before failing the build.
RUN for attempt in 1 2 3; do \
        composer install --no-dev --no-interaction --prefer-dist --no-scripts --no-progress && exit 0; \
        echo "composer install failed (attempt $attempt of 3); retrying" >&2; sleep $((attempt * 10)); \
    done; exit 1
COPY . .
COPY --from=frontend /build/public/build ./public/build
COPY docker/staging-fpm.conf /usr/local/etc/php-fpm.d/zz-staging.conf
COPY docker/staging-php.ini /usr/local/etc/php/conf.d/zz-staging.ini
RUN touch .env && mkdir -p storage/app/private && composer dump-autoload --no-dev --optimize --no-interaction \
    && chown -R www-data:www-data storage bootstrap/cache
USER www-data
CMD ["php-fpm", "-F"]
FROM nginx:stable-alpine@sha256:583b7f2fce1cdb8da5ad5c39ebd3c33b98b87d493190e548bdee1fa8c619c311 AS web
COPY docker/staging-nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=app /var/www/html/public /var/www/html/public
