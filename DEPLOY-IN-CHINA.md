# 迁移到境内主机：操作清单

目标：让 darling-02.cn 在境内直接打开（不跨境）。

## 0. 需要准备
- 一台境内服务器（Ubuntu 20.04+），公网 IP 记为 <IP>，开放 80/443
- darling-02.cn 已有备案，且接入商与这台服务器所在云厂商一致
  - 不一致 → 先在该云厂商做「新增接入备案」（1-20 个工作日）

## 1. 上传与解压
本机：
    scp blog-dist.zip root@<IP>:/var/www/
服务器：
    apt update && apt install -y unzip
    mkdir -p /var/www/blog && cd /var/www/blog
    unzip -o /var/www/blog-dist.zip

## 2. 起静态站（Caddy，自动 HTTPS）
    apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
    curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt | tee /etc/apt/sources.list.d/caddy-stable.list
    apt update && apt install -y caddy

写入 /etc/caddy/Caddyfile：

    darling-02.cn {
        root * /var/www/blog
        encode gzip
        try_files {path} /index.html
        file_server
    }

    systemctl reload caddy

注意：Caddy 取证书要等第 3 步 DNS 切完、80/443 从公网可达。

## 3. Cloudflare 改 DNS（关键）
把 darling-02.cn 那条 CNAME 删掉，换成：

    类型 A    名称 @（darling-02.cn）    内容 <IP>    代理状态：DNS only（灰云）

必须灰云。保持橙云 = 流量仍被引到境外 CF 边缘 = 仍然跨境 = 白搬。
同时把 www、rag 两条 Tunnel 记录一并改为指向 <IP>（或先删掉，主机就绪后再加）。

## 4. 验证
本机直连（不走代理）验证：
    curl -I --resolve darling-02.cn:443:<IP> https://darling-02.cn/
然后手机关掉 VPN、用 4G 打开 https://darling-02.cn/

## 5. 回滚
出问题就把 DNS 改回 CNAME my-blog-p5r.pages.dev + 橙云，立即恢复原状。

## 附：只在自己机器上先看到（Clash）
Clash for Windows → Profiles → 订阅右键 Edit → 在 rules: 第一行加：

    - DOMAIN-SUFFIX,darling-02.cn,🔰 选择节点

保存后重载配置。只有这个域名走节点，其他 .cn 照旧直连。
（订阅更新后可能被覆盖，重新加一次即可。）
