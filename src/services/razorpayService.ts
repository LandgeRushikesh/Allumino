// Razorpay Payment Service
interface RazorpayInstance {
  open: () => void;
  on: (event: string, callback: (data: unknown) => void) => void;
}

interface RazorpayConstructor {
  new (options: RazorpayConfig): RazorpayInstance;
}

interface RazorpayConfig {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id?: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: {
    [key: string]: string;
  };
  theme?: {
    color: string;
  };
  handler: (response: RazorpayResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

declare global {
  interface Window {
    Razorpay: RazorpayConstructor;
  }
}

export interface RazorpayOptions {
  key: string;
  amount: number; // Amount in paise (smallest currency unit)
  currency: string;
  name: string;
  description: string;
  order_id?: string;
  handler: (response: RazorpayResponse) => void;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: {
    [key: string]: string;
  };
  theme?: {
    color: string;
  };
  onPaymentSuccess?: (response: RazorpayResponse) => void;
  onPaymentFailure?: (error: RazorpayError) => void;
}

export interface RazorpayResponse {
  razorpay_payment_id: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
}

export interface RazorpayError {
  error: {
    code: string;
    description: string;
    source: string;
    step: string;
    reason: string;
    metadata: {
      order_id?: string;
      payment_id?: string;
    };
  };
}

// Load Razorpay script dynamically
export const loadRazorpayScript = (): Promise<void> => {
  return new Promise((resolve, reject) => {
    // Check if Razorpay is already loaded
    if (window.Razorpay) {
      resolve();
      return;
    }

    // Check if script is already being loaded
    const existingScript = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]') as HTMLScriptElement;
    if (existingScript) {
      // If script exists but Razorpay not loaded, wait for it
      const checkInterval = setInterval(() => {
        if (window.Razorpay) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);

      // Timeout after 10 seconds
      setTimeout(() => {
        clearInterval(checkInterval);
        if (!window.Razorpay) {
          reject(new Error('Razorpay script loading timeout'));
        }
      }, 10000);

      existingScript.addEventListener('load', () => {
        clearInterval(checkInterval);
        // Wait a bit more for Razorpay to initialize
        setTimeout(() => resolve(), 100);
      });
      existingScript.addEventListener('error', () => {
        clearInterval(checkInterval);
        reject(new Error('Failed to load Razorpay script'));
      });
      return;
    }

    // Create and load script
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.crossOrigin = 'anonymous';
    
    script.onload = () => {
      // Wait a bit for Razorpay to initialize
      setTimeout(() => {
        if (window.Razorpay) {
          resolve();
        } else {
          reject(new Error('Razorpay SDK not available after script load'));
        }
      }, 100);
    };
    
    script.onerror = () => {
      reject(new Error('Failed to load Razorpay script. Please check your internet connection.'));
    };
    
    document.body.appendChild(script);
  });
};

// Initialize Razorpay payment
export const initiatePayment = async (options: RazorpayOptions): Promise<void> => {
  try {
    // Load Razorpay script if not already loaded
    await loadRazorpayScript();

    // Wait a bit to ensure script is fully loaded
    await new Promise(resolve => setTimeout(resolve, 100));

    // Verify Razorpay is available
    if (!window.Razorpay) {
      throw new Error('Razorpay SDK not loaded. Please check your internet connection.');
    }

    // Validate key format
    if (!options.key || (!options.key.startsWith('rzp_test_') && !options.key.startsWith('rzp_live_'))) {
      throw new Error('Invalid Razorpay Key ID. Please check your environment variables.');
    }

    // Create Razorpay instance with proper configuration
    const razorpayOptions: RazorpayConfig = {
      key: options.key,
      amount: options.amount,
      currency: options.currency || 'INR',
      name: options.name || 'Allumino',
      description: options.description || 'Payment',
      prefill: {
        name: options.prefill?.name || '',
        email: options.prefill?.email || '',
        contact: options.prefill?.contact || '',
      },
      notes: options.notes || {},
      theme: {
        color: options.theme?.color || '#F97316',
      },
      handler: (response: RazorpayResponse) => {
        // Payment successful - call the handler
        if (options.handler) {
          options.handler(response);
        }
        if (options.onPaymentSuccess) {
          options.onPaymentSuccess(response);
        }
      },
      modal: {
        ondismiss: () => {
          // Handle modal close/cancellation
          if (options.onPaymentFailure) {
            options.onPaymentFailure({
              error: {
                code: 'USER_CLOSED',
                description: 'Payment cancelled by user',
                source: 'client',
                step: 'payment',
                reason: 'user_closed',
                metadata: {},
              },
            });
          }
        },
      },
    };

    // Add order_id if provided
    if (options.order_id) {
      razorpayOptions.order_id = options.order_id;
    }

    // Create Razorpay instance
    const razorpay = new window.Razorpay(razorpayOptions);

    // Set up error handler
    razorpay.on('payment.failed', (error: unknown) => {
      console.error('Razorpay payment failed:', error);
      if (options.onPaymentFailure) {
        const razorpayError = error as RazorpayError;
        options.onPaymentFailure(razorpayError);
      }
    });

    // Open Razorpay checkout
    razorpay.open();
  } catch (error) {
    console.error('Error initiating Razorpay payment:', error);
    if (options.onPaymentFailure) {
      options.onPaymentFailure({
        error: {
          code: 'INIT_ERROR',
          description: error instanceof Error ? error.message : 'Failed to initialize payment',
          source: 'client',
          step: 'initialization',
          reason: 'init_error',
          metadata: {},
        },
      });
    }
    throw error;
  }
};

