# Razorpay Payment Gateway Setup Guide

## Overview
This guide will help you set up Razorpay payment gateway for donation payments in the Allumino application.

## Step 1: Create Razorpay Account

1. Go to https://razorpay.com/
2. Sign up for a free account
3. Complete the KYC (Know Your Customer) verification process
4. Activate your account

## Step 2: Get API Keys

1. Log in to your Razorpay Dashboard
2. Go to **Settings** → **API Keys**
3. Click on **Generate Test Key** (for development) or use **Live Keys** (for production)
4. Copy your **Key ID** (starts with `rzp_test_` for test mode or `rzp_live_` for live mode)
5. Copy your **Key Secret** (keep this secure, only used on backend if needed)

**Note:** For frontend integration, you only need the **Key ID**. The Key Secret should never be exposed in frontend code.

## Step 3: Update Environment Variables

Create a `.env` file in the root directory (same level as `package.json`) and add the Razorpay Key ID:

```env
# Razorpay Configuration
VITE_RAZORPAY_KEY_ID=rzp_test_RpU2vnSv6S8LKo
```

**Important Security Note:**
- ✅ **Key ID** (starts with `rzp_test_` or `rzp_live_`) - Safe to use in frontend
- ❌ **Key Secret** - NEVER add this to frontend code! It should only be used on backend servers.

Your Key ID: `rzp_test_RpU2vnSv6S8LKo`
Your Key Secret: `17AQ39clGsqZrx0sEvbW94EK` (Keep this secure, use only on backend)

**For Production:**
```env
VITE_RAZORPAY_KEY_ID=rzp_live_xxxxxxxxxxxxx
```

## Step 4: Restart Development Server

After updating `.env`, restart your development server:

```bash
npm run dev
```

## Step 5: Test Payment Flow

1. Navigate to the Campaigns page
2. Click on "Donate Now" for any active campaign
3. Enter a donation amount
4. Click "Donate Now" button
5. Razorpay payment modal will open
6. Use test card details (for test mode):
   - **Card Number:** `4111 1111 1111 1111`
   - **Expiry:** Any future date (e.g., `12/25`)
   - **CVV:** Any 3 digits (e.g., `123`)
   - **Name:** Any name

## Payment Flow

1. **User clicks "Donate Now"** → Opens Razorpay payment modal
2. **User completes payment** → Razorpay processes payment
3. **Payment successful** → Donation record is saved to Firestore with:
   - User information
   - Donation amount
   - Payment ID (from Razorpay)
   - Timestamp
4. **Campaign amount updated** → Total raised amount is updated
5. **Success message** → User sees confirmation

## Features

✅ **Secure Payment Processing** - All payments handled by Razorpay
✅ **Payment Tracking** - Each donation includes Razorpay payment ID
✅ **User-Friendly** - Pre-filled user information in payment form
✅ **Error Handling** - Proper error messages for failed/cancelled payments
✅ **Real-time Updates** - Campaign totals update immediately after payment

## Test Cards (Test Mode Only)

### Successful Payment
- **Card:** `4111 1111 1111 1111`
- **Expiry:** Any future date
- **CVV:** Any 3 digits

### Failed Payment
- **Card:** `4000 0000 0000 0002`
- **Expiry:** Any future date
- **CVV:** Any 3 digits

### Insufficient Funds
- **Card:** `4000 0000 0000 9995`
- **Expiry:** Any future date
- **CVV:** Any 3 digits

## Production Setup

1. Complete Razorpay KYC verification
2. Switch to **Live Mode** in Razorpay Dashboard
3. Generate **Live API Keys**
4. Update `.env` with live Key ID
5. Test with real payment (small amount)
6. Monitor transactions in Razorpay Dashboard

## Troubleshooting

### Error: "Payment gateway not configured"
- Make sure `VITE_RAZORPAY_KEY_ID` is set in `.env` file in the root directory
- The key should be: `VITE_RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxxx`
- **Important:** Restart development server after updating `.env`
- Check that the key starts with `rzp_test_` (for test) or `rzp_live_` (for production)

### Error: "Oops! Something went wrong. Payment Failed"
- **Check your Razorpay Key ID:**
  1. Go to Razorpay Dashboard → Settings → API Keys
  2. Make sure you're copying the **Key ID** (not Key Secret)
  3. Key ID starts with `rzp_test_` for test mode
  4. Copy the entire key including the prefix
- **Verify .env file:**
  1. Make sure `.env` file is in the root directory (same level as `package.json`)
  2. Format: `VITE_RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxxx` (no quotes, no spaces around `=`)
  3. Restart the dev server: `npm run dev`
- **Check browser console:**
  - Open browser DevTools (F12)
  - Check Console tab for specific error messages
  - Check Network tab for failed requests

### Error: 401 Unauthorized
- This usually means the Razorpay Key ID is incorrect or invalid
- Double-check the key in Razorpay Dashboard
- Make sure you're using the **Test Key ID** (starts with `rzp_test_`) for development
- Regenerate the key if needed in Razorpay Dashboard

### Error: "Razorpay SDK not loaded"
- Check internet connection
- Razorpay script loads from CDN (https://checkout.razorpay.com)
- Check browser console for script loading errors
- Try refreshing the page
- Check if any ad blockers are blocking the script

### Protocol Mismatch Error (http vs https)
- This is a browser security warning but shouldn't block payment
- For production, use HTTPS
- For local development, this warning can be ignored
- The payment should still work despite this warning

### Payment Modal Not Opening
- Check browser console for errors
- Verify Razorpay Key ID is correct and properly formatted
- Make sure amount is valid (minimum ₹1)
- Check if popup blockers are enabled
- Try in incognito/private mode

### Payment Successful but Donation Not Recorded
- Check Firestore permissions
- Check browser console for errors
- Verify user is authenticated
- Check network tab for Firestore requests
- Verify Firestore rules allow write access to `fundingCampaigns` collection

### Common Issues Checklist
1. ✅ `.env` file exists in root directory
2. ✅ `VITE_RAZORPAY_KEY_ID` is set correctly
3. ✅ Key starts with `rzp_test_` or `rzp_live_`
4. ✅ No quotes around the key value
5. ✅ Dev server restarted after adding `.env`
6. ✅ Using Test Key ID for development
7. ✅ Internet connection is active
8. ✅ Browser console checked for specific errors

## Security Notes

⚠️ **Important:**
- Never expose your **Key Secret** in frontend code
- Always use **Key ID** in frontend
- For production, consider implementing backend verification
- Use HTTPS in production
- Validate payment on backend if handling sensitive data

## Support

For Razorpay support:
- Documentation: https://razorpay.com/docs/
- Support: support@razorpay.com
- Dashboard: https://dashboard.razorpay.com/

