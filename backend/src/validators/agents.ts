import { z } from "zod";

// ============================================================
// CREATE AGENT (Admin)
// ============================================================

export const createAgentSchema = z.object({
  fullName: z.string().min(2, "Full name is required").max(255),
  phone: z.string().min(10, "Valid phone number is required").max(20),
  email: z.string().email("Valid email is required"),
  address: z.string().optional(),
  joiningDate: z.string().datetime().optional(), // ISO string
  status: z.enum(["active", "inactive"]).default("active"),

    // Identity
  panNumber: z.string().max(20).optional(),
  aadhaarNumber: z
    .string()
    .regex(/^\d{12}$/, "Aadhaar number must be 12 digits")
    .optional()
    .or(z.literal("")),
  aadhaarLast4: z.string().length(4).optional(),

  // Bank
  accountHolderName: z.string().max(255).optional(),
  bankAccountNumber: z.string().max(50).optional(),
  ifscCode: z.string().max(20).optional(),
  bankName: z.string().max(255).optional(),
  branchName: z.string().max(255).optional(),

  // UPI QR (will be uploaded separately usually)
  upiQrUrl: z.string().url().optional().or(z.literal("")),
});

// ============================================================
// UPDATE AGENT (Admin)
// ============================================================

export const updateAgentSchema = createAgentSchema.partial().extend({
  status: z.enum(["active", "inactive"]).optional(),
});

// ============================================================
// AGENT LOGIN
// ============================================================

export const agentLoginSchema = z.object({
  loginCode: z.string().min(6, "Login code is required"),
});

// ============================================================
// UPDATE AGENT PRODUCT PRICE
// ============================================================

export const updateAgentProductPriceSchema = z.object({
  productId: z.string().min(1),
  agentSellingPrice: z.number().int().positive("Price must be a positive integer"),
});

// ============================================================
// RESET AGENT PRODUCT PRICE
// ============================================================

export const resetAgentProductPriceSchema = z.object({
  productId: z.string().min(1),
});

// ============================================================
// RECORD PAYOUT (Admin)
// ============================================================

export const recordPayoutSchema = z.object({
  agentId: z.string().uuid(),
  amount: z.number().int().positive("Amount must be positive"),
  paymentMethod: z.string().max(50).optional(),
  paymentReference: z.string().max(100).optional(),
  payoutDate: z.string().datetime(), // ISO string
  notes: z.string().optional(),
  commissionIds: z.array(z.string().uuid()).optional(), // which commissions are being paid
});

// ============================================================
// COMMISSION ADJUSTMENT / REVERSAL (Admin)
// ============================================================

export const adjustOrderCommissionSchema = z.object({
  orderId: z.string().min(1),
  mode: z.enum(["full_reverse", "partial_refund"]),
  // Required only for partial_refund: e.g. refundAmount = 500 out of order total, or ratio 0..1
  refundAmount: z.number().positive().optional(),
  reason: z.string().min(2).max(500),
});

export const markCommissionsPayableSchema = z.object({
  commissionIds: z.array(z.string().uuid()).min(1),
});