# NextOrder — User Guide & System Overview

**Version:** 2.2.0  
**Developer:** Roni Riman  
**Built by:** NextDigital  
**Status:** Testing Successful ✅

---

## 1. Getting Started — Connect Your Store

NextOrder is designed for simplicity. There is no separate account registration or login required. Simply connect your WooCommerce store to get started.

### Steps to Connect Your Store

1. Open the NextOrder app or web application.
2. Enter your **Website URL** (your full HTTPS WooCommerce website address).
3. Enter your **WordPress Username**.
4. Enter your **WordPress Application Password**.

### How to Generate an Application Password

1. Log in to your WordPress dashboard.
2. Navigate to **Users → Profile**.
3. Find the **Application Passwords** section.
4. Enter `NextOrder` as the application name.
5. Click **Add New Application Password**.
6. Copy the generated password and use it to connect your store.

> **Important:** Use a WordPress Application Password instead of your regular WordPress account password.

Once you have entered your credentials, tap **Connect Store**. NextOrder will verify your connection and take you directly to your store dashboard.

---

## 2. Core System & Features

### Local-First Data Management

NextOrder stores your store data locally on your device using an SQLite database. This allows you to access previously synced information even when you are offline.

- Local storage of orders, products and customer information.
- Full WooCommerce data JSON stored for supported records.
- Offline access to cached information.
- Faster data loading and improved usability.

### Direct WooCommerce Synchronization

NextOrder communicates directly with your WooCommerce REST API.

- Direct synchronization between your device and WooCommerce.
- Manual and supported background synchronization.
- Offline action queue for supported pending actions.
- Automatic synchronization when connectivity is restored.
- Last Sync status indicator.

### Order Management

Manage your WooCommerce orders from a single interface.

- Browse and search orders.
- Filter orders by status.
- View complete order details.
- Access billing and shipping information.
- View ordered products, quantities and pricing.
- Add order notes.
- Manage order tags and checklists.
- Update order status.
- Export order data to CSV.
- Access customer phone numbers for calling or WhatsApp.
- Copy customer contact information.
- View raw WooCommerce order JSON.

### Customer Management

NextOrder provides a unified customer view, including registered customers and guest buyers identified through orders.

- Customer name, phone and email.
- Billing and shipping addresses.
- Customer location information.
- Order history.
- Customer purchase details.
- Complete supported WooCommerce customer data.

### Inventory & Product Management

Keep track of your products and inventory directly from your device.

- Browse products.
- View product images.
- Check product prices.
- View SKU information.
- Monitor stock availability.
- View stock status and product details.

### Multi-Store Management

Manage multiple WooCommerce stores from a single application.

- Connect multiple stores.
- Switch between connected stores.
- Isolated data for each store.
- Store-specific credentials.
- Individual sync status and settings.

### Real-Time Order Notifications (Optional)

NextOrder supports an optional real-time notification system through a Cloudflare Worker notification bridge.

- Instant new-order notifications through the configured bridge.
- Optional Cloudflare Worker integration.
- Background or periodic synchronization as an alternative.

---

## 3. Storage, Security & Privacy

NextOrder is designed with a local-first architecture to minimize reliance on external application servers.

### Security

- Store credentials are encrypted using supported secure storage mechanisms.
- Android credentials are protected through the device's secure storage / Keystore-based mechanisms where supported.
- Web credentials are stored using the application's encrypted storage implementation.
- No raw password storage is intended.

### Privacy

- Your store data is retrieved directly from your WooCommerce website.
- No NextOrder central server is required for normal store data synchronization.
- Store data is maintained locally on your device.
- Your store credentials and local data remain managed within your connected application environment.

---

## 4. Storage & Data Controls

You can manage locally stored information from the application settings.

Available controls include:

- Inspect local storage data.
- Export supported data to CSV.
- Clear application cache.
- Clear notifications.
- Disconnect a connected store.
- Remove local application data.

> **Note:** Disconnecting a store removes its stored credentials. Cached data may remain on your device until you choose to clear it.

---

## 5. Settings & Customization

NextOrder includes configurable settings to personalize your experience.

- Sync preferences.
- English and বাংলা language support.
- Haptic feedback.
- Notification preferences.
- Webhook configuration.
- Security and privacy settings.
- Store connection status.

---

## 6. Technical Overview

| Component | Technology / Architecture |
|---|---|
| Store Platform | WooCommerce |
| API | WooCommerce REST API |
| Local Database | SQLite |
| Data Architecture | Local-first |
| Synchronization | Direct API synchronization |
| Offline Support | Cached data & supported pending action queue |
| Secure Credential Storage | Device secure storage / supported encrypted storage |
| Android Security | Keystore-based protection where supported |
| Notifications | Optional Cloudflare Worker bridge |
| Multi-Store Support | Yes |

---

## 7. Credits & Version Information

**Application:** NextOrder  
**Built by:** NextDigital  
**Developer:** Roni Riman  
**Version:** 2.2.0  
**Status:** Testing Successful ✅

*NextOrder — Simplify WooCommerce Store Management.*