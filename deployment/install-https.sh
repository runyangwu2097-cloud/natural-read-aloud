#!/usr/bin/env bash
set -Eeuo pipefail

if [[ $EUID != 0 || $# != 2 || ! $1 =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ || ! $2 =~ ^[a-z_][a-z0-9_-]*$ ]]; then
    printf 'Usage: sudo bash install-https.sh PUBLIC_IPV4 MODEL_USER\n' >&2
    exit 2
fi
address=$1
model_user=$2
nginx_site=/etc/nginx/sites-available/natural-read-aloud
acme_root=/var/www/natural-read-aloud-acme
certbot=/opt/natural-read-aloud-certbot/bin/certbot
live="/etc/letsencrypt/live/$address"

curl -fsS --max-time 5 http://127.0.0.1:18733/health >/dev/null
loginctl enable-linger "$model_user"
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends nginx python3-venv ca-certificates
if [[ ! -x "$certbot" ]]; then
    python3 -m venv /opt/natural-read-aloud-certbot
    /opt/natural-read-aloud-certbot/bin/pip install 'certbot>=5.4,<6'
fi
install -d -m 0755 "$acme_root"
if [[ ! -e "$nginx_site" ]]; then
    cat > "$nginx_site" <<NGINX
server {
    listen 80;
    server_name $address;
    location ^~ /.well-known/acme-challenge/ {
        root $acme_root;
        try_files \$uri =404;
    }
    location / { return 404; }
}
NGINX
fi
ln -sfn -- "$nginx_site" /etc/nginx/sites-enabled/natural-read-aloud
nginx -t
systemctl enable --now nginx
systemctl reload nginx

"$certbot" certonly --non-interactive --agree-tos --register-unsafely-without-email \
    --preferred-profile shortlived --webroot --webroot-path "$acme_root" \
    --cert-name "$address" --ip-address "$address" \
    --deploy-hook "/usr/bin/systemctl reload nginx"

cat > "$nginx_site" <<NGINX
server {
    listen 80;
    server_name $address;
    location ^~ /.well-known/acme-challenge/ {
        root $acme_root;
        try_files \$uri =404;
    }
    location / { return 404; }
}
server {
    listen 443 ssl;
    server_name $address;
    ssl_certificate $live/fullchain.pem;
    ssl_certificate_key $live/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 8k;
    client_body_timeout 8s;
    access_log off;
    location / {
        proxy_pass http://127.0.0.1:18733;
        proxy_http_version 1.1;
        proxy_read_timeout 30s;
    }
}
NGINX
nginx -t
systemctl reload nginx

cat > /etc/systemd/system/natural-read-aloud-certbot.service <<UNIT
[Unit]
Description=Renew the Natural Read Aloud HTTPS certificate

[Service]
Type=oneshot
ExecStart=$certbot renew --quiet --deploy-hook "/usr/bin/systemctl reload nginx"
UNIT
cat > /etc/systemd/system/natural-read-aloud-certbot.timer <<'UNIT'
[Unit]
Description=Check the Natural Read Aloud HTTPS certificate every twelve hours

[Timer]
OnCalendar=*-*-* 00,12:00:00
Persistent=true

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now natural-read-aloud-certbot.timer
curl -fsS --max-time 5 --resolve "$address:443:127.0.0.1" "https://$address/health"
