-- PostgreSQL Reference Schema for D-Zone Marketplace & Home Services
-- Note: Hibernate JPA (spring.jpa.hibernate.ddl-auto=update) automatically creates and evolves
-- these tables in both H2 (default local dev) and PostgreSQL (--spring.profiles.active=postgres).

CREATE TABLE IF NOT EXISTS users (
    uid VARCHAR(128) PRIMARY KEY,
    display_name VARCHAR(80) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    password_hash VARCHAR(255),
    phone VARCHAR(24) NOT NULL DEFAULT '',
    address_line VARCHAR(200) NOT NULL DEFAULT '',
    city VARCHAR(80) NOT NULL DEFAULT '',
    postal_code VARCHAR(16) NOT NULL DEFAULT '',
    account_mode VARCHAR(20) NOT NULL DEFAULT 'buyer',
    email_verified BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    deactivated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS seller_stores (
    seller_id VARCHAR(128) PRIMARY KEY REFERENCES users(uid),
    store_name VARCHAR(80) NOT NULL,
    tagline VARCHAR(160) NOT NULL DEFAULT '',
    category_focus VARCHAR(64) NOT NULL,
    registered_categories TEXT NOT NULL,
    address_line VARCHAR(200) DEFAULT '',
    city VARCHAR(80) NOT NULL,
    postal_code VARCHAR(16) DEFAULT '',
    gst_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
    product_id VARCHAR(128) PRIMARY KEY,
    seller_id VARCHAR(128) NOT NULL,
    store_name VARCHAR(80) NOT NULL,
    title VARCHAR(120) NOT NULL,
    brand VARCHAR(60) NOT NULL,
    category VARCHAR(64) NOT NULL,
    sub_category VARCHAR(60) NOT NULL,
    description VARCHAR(1000) NOT NULL,
    price DOUBLE PRECISION NOT NULL,
    mrp DOUBLE PRECISION NOT NULL,
    stock INTEGER NOT NULL,
    stock_pincode VARCHAR(16) DEFAULT '',
    sizes TEXT NOT NULL,
    size_stock TEXT NOT NULL,
    color VARCHAR(40) NOT NULL,
    fabric VARCHAR(60) NOT NULL,
    image_url VARCHAR(500) NOT NULL,
    image_urls TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    sold_count INTEGER NOT NULL DEFAULT 0,
    last_order_id VARCHAR(128) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
    order_id VARCHAR(128) PRIMARY KEY,
    order_number VARCHAR(24) NOT NULL,
    buyer_id VARCHAR(128) NOT NULL,
    buyer_name VARCHAR(80) NOT NULL,
    buyer_phone VARCHAR(24) NOT NULL,
    shipping_address VARCHAR(200) NOT NULL,
    shipping_city VARCHAR(80) NOT NULL,
    shipping_postal_code VARCHAR(16) NOT NULL,
    seller_id VARCHAR(128) NOT NULL,
    store_name VARCHAR(80) NOT NULL,
    product_id VARCHAR(128) NOT NULL,
    product_title VARCHAR(120) NOT NULL,
    product_image VARCHAR(500) NOT NULL,
    size VARCHAR(32) NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price DOUBLE PRECISION NOT NULL,
    total_amount DOUBLE PRECISION NOT NULL,
    platform_fee DOUBLE PRECISION NOT NULL,
    seller_net_amount DOUBLE PRECISION NOT NULL,
    payment_method VARCHAR(16) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'placed',
    tracking_code VARCHAR(40) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
