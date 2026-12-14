CREATE TYPE "public"."razorpay_purpose" AS ENUM('order', 'balance');--> statement-breakpoint
CREATE TYPE "public"."razorpay_status" AS ENUM('created', 'processing', 'paid', 'failed');--> statement-breakpoint
CREATE TABLE "razorpay_checkouts" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"purpose" "razorpay_purpose" NOT NULL,
	"status" "razorpay_status" DEFAULT 'created' NOT NULL,
	"amount_paise" integer NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"customer_email" varchar(255) NOT NULL,
	"payload" jsonb,
	"order_id" varchar(50),
	"razorpay_payment_id" varchar(64),
	"payment_method" varchar(30),
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone,
	CONSTRAINT "razorpay_checkouts_razorpay_payment_id_unique" UNIQUE("razorpay_payment_id")
);
--> statement-breakpoint
ALTER TABLE "razorpay_checkouts" ADD CONSTRAINT "razorpay_checkouts_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "razorpay_checkouts_order_id_idx" ON "razorpay_checkouts" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "razorpay_checkouts_status_idx" ON "razorpay_checkouts" USING btree ("status");