# flowOS API — production image (ADR 0042).
# PHP 8.2 matches apps/api/composer.json and CI. First-cut app server is
# `artisan serve` behind nginx (same runtime as local dev); FPM/Octane is
# the recorded upgrade path, not this image.
FROM php:8.2-cli-bookworm

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
 git unzip libpq-dev libzip-dev \
 && pecl install redis \
 && docker-php-ext-enable redis \
 && docker-php-ext-install pdo pdo_pgsql opcache \
 && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/api

# Install PHP deps first for layer caching.
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-interaction --prefer-dist --no-progress --no-scripts

COPY . ./

RUN composer dump-autoload --optimize --no-dev \
    && php artisan package:discover --ansi \
    && chown -R www-data:www-data storage bootstrap/cache \
    && php artisan storage:link || true

USER www-data

# /api/v1/health is process-liveness only and never touches Redis/DB.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD php -r 'exit(@file_get_contents("http://127.0.0.1:8000/api/v1/health") === false ? 1 : 0);'

EXPOSE 8000

CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8000"]
