---
description: Running the RoadWizard Pro Mobile App via Expo Go
---

To run the mobile application on your physical device using Expo Go, follow these steps:

1. **Start the Web App**: 
   Ensure your main web application is running first.
   ```powershell
   // turbo
   npm run dev
   ```

2. **Navigate to the Mobile project**:
   Open a new terminal in the `mobile` directory.

3. **Install Mobile Dependencies**:
   If you haven't already, install the necessary packages.
   ```powershell
   npm install
   ```

4. **Launch Expo**:
   Start the Expo development server.
   ```powershell
   npx expo start
   ```

5. **Connect your Phone**:
   - Open the **Expo Go** app on your iPhone or Android.
   - Scan the QR code appearing in your terminal.
   - Ensure your phone and computer are on the same Wi-Fi network (**Wi-Fi: 192.168.0.105**).
