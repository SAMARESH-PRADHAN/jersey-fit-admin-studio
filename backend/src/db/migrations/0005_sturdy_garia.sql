CREATE TYPE "public"."agent_status" AS ENUM('active', 'inactive');--> statement-breakpoint
CREATE TYPE "public"."commission_status" AS ENUM('pending', 'payable', 'paid', 'reversed');--> statement-breakpoint
CREATE TABLE "agent_commissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" uuid NOT NULL,
	"order_id" varchar(50) NOT NULL,
	"order_item_id" uuid NOT NULL,
	"original_unit_price" integer NOT NULL,
	"agent_unit_price" integer NOT NULL,
	"eligible_margin_per_unit" integer NOT NULL,
	"quantity" integer NOT NULL,
	"total_eligible_margin" integer NOT NULL,
	"agent_commission" integer NOT NULL,
	"company_commission" integer NOT NULL,
	"status" "commission_status" DEFAULT 'pending' NOT NULL,
	"payout_id" uuid,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" uuid NOT NULL,
	"amount" integer NOT NULL,
	"payment_method" varchar(50),
	"payment_reference" varchar(100),
	"payout_date" timestamp with time zone NOT NULL,
	"notes" text,
	"created_by_admin_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_product_prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" uuid NOT NULL,
	"product_id" varchar(100) NOT NULL,
	"agent_selling_price" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_code" varchar(20) NOT NULL,
	"referral_token" varchar(64) NOT NULL,
	"login_code_hash" varchar(255) NOT NULL,
	"full_name" varchar(255) NOT NULL,
	"phone" varchar(20) NOT NULL,
	"email" varchar(255) NOT NULL,
	"address" text,
	"joining_date" timestamp with time zone DEFAULT now() NOT NULL,
	"status" "agent_status" DEFAULT 'active' NOT NULL,
	"pan_number" text,
	"aadhaar_last4" varchar(4),
	"account_holder_name" varchar(255),
	"bank_account_number" text,
	"ifsc_code" varchar(20),
	"bank_name" varchar(255),
	"branch_name" varchar(255),
	"upi_qr_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agents_agent_code_unique" UNIQUE("agent_code"),
	CONSTRAINT "agents_referral_token_unique" UNIQUE("referral_token")
);
--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "original_unit_price" integer;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "agent_unit_price" integer;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "eligible_margin_per_unit" integer;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "agent_commission_per_unit" integer;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "company_commission_per_unit" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "agent_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "referral_token_snapshot" varchar(64);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "order_source" varchar(20) DEFAULT 'normal' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "agent_commission_total" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "company_commission_total" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_commissions" ADD CONSTRAINT "agent_commissions_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_commissions" ADD CONSTRAINT "agent_commissions_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_commissions" ADD CONSTRAINT "agent_commissions_order_item_id_order_items_id_fk" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_commissions" ADD CONSTRAINT "agent_commissions_payout_id_agent_payouts_id_fk" FOREIGN KEY ("payout_id") REFERENCES "public"."agent_payouts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_payouts" ADD CONSTRAINT "agent_payouts_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_payouts" ADD CONSTRAINT "agent_payouts_created_by_admin_id_admin_users_id_fk" FOREIGN KEY ("created_by_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_product_prices" ADD CONSTRAINT "agent_product_prices_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_product_prices" ADD CONSTRAINT "agent_product_prices_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_commissions_order_item_unique_idx" ON "agent_commissions" USING btree ("order_item_id");--> statement-breakpoint
CREATE INDEX "agent_commissions_agent_id_idx" ON "agent_commissions" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "agent_commissions_order_id_idx" ON "agent_commissions" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "agent_commissions_status_idx" ON "agent_commissions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "agent_commissions_payout_id_idx" ON "agent_commissions" USING btree ("payout_id");--> statement-breakpoint
CREATE INDEX "agent_payouts_agent_id_idx" ON "agent_payouts" USING btree ("agent_id");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_product_unique_idx" ON "agent_product_prices" USING btree ("agent_id","product_id");--> statement-breakpoint
CREATE INDEX "agent_product_prices_agent_id_idx" ON "agent_product_prices" USING btree ("agent_id");--> statement-breakpoint
CREATE UNIQUE INDEX "agents_agent_code_idx" ON "agents" USING btree ("agent_code");--> statement-breakpoint
CREATE UNIQUE INDEX "agents_referral_token_idx" ON "agents" USING btree ("referral_token");--> statement-breakpoint
CREATE INDEX "agents_status_idx" ON "agents" USING btree ("status");--> statement-breakpoint
CREATE INDEX "agents_email_idx" ON "agents" USING btree ("email");--> statement-breakpoint
CREATE INDEX "agents_phone_idx" ON "agents" USING btree ("phone");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_agent_id_idx" ON "orders" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "orders_order_source_idx" ON "orders" USING btree ("order_source");