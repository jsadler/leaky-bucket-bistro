// VULN: secrets bundled into client JS (fake values)
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';
export const AWS_ACCESS_KEY_ID = 'AKIAIOSFODNN7EXAMPLE';
export const AWS_SECRET_ACCESS_KEY = 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY';
export const STRIPE_KEY = 'sk_test_EXAMPLE_not_a_real_key';
