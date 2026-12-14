
import bcrypt from "bcryptjs";
import { db } from "./index.js";
import { adminUsers } from "./schema/auth.js";
import { categories, products, subcategories } from "./schema/catalog.js";
import { storeSettings, customDesignOptions } from "./schema/settings.js";

export async function seedDatabase() {
  console.log("Seeding Jersifit database (admin + categories only)...");

  // 1. Admin user only
  const adminEmail = process.env.INITIAL_ADMIN_EMAIL || "admin@jerseyfit.in";
  const adminPass = process.env.INITIAL_ADMIN_PASSWORD || "admin1234";
  const passwordHash = await bcrypt.hash(adminPass, 10);

  await db
    .insert(adminUsers)
    .values({
      email: adminEmail.toLowerCase(),
      passwordHash,
      name: process.env.INITIAL_ADMIN_NAME || "Store Administrator",
      role: "admin",
      active: true,
    })
    .onConflictDoNothing();

  // 2. Minimal store settings (optional but useful)
  await db
    .insert(storeSettings)
    .values({
      id: 1,
      storeName: "Jersifit",
      supportEmail: "jersifitofficials@gmail.com",
      supportPhone: "+91 97776 24205",
      gstRate: "5.00",
    })
    .onConflictDoNothing();

  // 3. Categories + subcategories
  const catEntries = [
    {
      slug: "custom-team-jersey",
      label: "Custom Team Jersey",
      family: "customisable" as const,
      type: "custom" as const,
      section: "Custom Team Jersey",
      description: "Custom jerseys for clubs, teams, and events.",
      image: "",
      subs: [
        { slug: "all-over-print", label: "All Over Printed Jersey" },
        { slug: "front-print", label: "Front Printed Jersey" },
        { slug: "back-print", label: "Back Printed Jersey" },
        { slug: "cricket", label: "Cricket Jersey" },
        { slug: "football", label: "Football Jersey" },
        { slug: "volleyball", label: "Volleyball Jersey" },
        { slug: "basketball", label: "Basketball Jersey" },
        { slug: "kabaddi", label: "Kabaddi Jersey" },
        { slug: "ganesh-puja", label: "Ganesh Puja Jersey" },
        { slug: "morning-walk", label: "Morning Walk Group" },
        { slug: "marathon", label: "Marathon" },
      ],
    },
    {
      slug: "custom-premium",
      label: "Custom Premium Collection",
      family: "customisable" as const,
      type: "premium" as const,
      section: "Custom Premium Collection",
      description: "Premium custom jerseys",
      image: "",
      subs: [],
    },
    {
      slug: "top-wear",
      label: "Sports Top Wear",
      family: "readymade" as const,
      type: "readymade" as const,
      section: "Sports Top Wear",
      description: "Ready-to-wear sports tops",
      image: "",
      subs: [
        { slug: "all-sports-top-wear", label: "All Sports Top Wear" },
        { slug: "round-neck", label: "Round Neck T-shirt" },
        { slug: "polo-neck", label: "Polo Neck T-shirt" },
      ],
    },
    {
      slug: "winter-top-wear",
      label: "Winter Sports Wear",
      family: "readymade" as const,
      type: "readymade" as const,
      section: "Winter Sports Wear",
      description: "Warm sportswear essentials",
      image: "",
      subs: [
        { slug: "all-winter-sports-wear", label: "All Winter Sports Wear" },
        { slug: "hoodie", label: "Premium Hoodies" },
        { slug: "sweatshirt", label: "Sweatshirt" },
        { slug: "oversized-tshirt", label: "Oversized T-shirts" },
      ],
    },
     {
      slug: "custom-tshirt",
      label: "Custom Your Design",
      family: "customisable" as const,
      type: "custom-tshirt" as const,
      section: "Custom Your Design",
      description: "Upload your own custom jersey design.",
      image: "",
      subs: [],
    },
  ];

  for (const cat of catEntries) {
    await db
      .insert(categories)
      .values({
        slug: cat.slug,
        label: cat.label,
        family: cat.family,
        type: cat.type,
        section: cat.section,
        description: cat.description,
        image: cat.image,
      })
      .onConflictDoNothing();

    for (const sub of cat.subs) {
      await db
        .insert(subcategories)
        .values({
          categorySlug: cat.slug,
          slug: sub.slug,
          label: sub.label,
        })
        .onConflictDoNothing();
    }
  }
 // 3. Custom Design Options
  // const designOpts = [
  //   { id: "front-printed-jersey", name: "Front Printed Jersey", price: 599, description: "Your artwork printed on the front of the jersey." },
  //   { id: "front-back-printed-jersey", name: "Front & Back Printed Jersey", price: 749, description: "Custom artwork printed on both sides." },
  //   { id: "all-over-print-jersey", name: "All Over Print Jersey", price: 899, description: "Full-coverage custom jersey design." },
  // ];
  // for (const opt of designOpts) {
  //   await db.insert(customDesignOptions).values(opt).onConflictDoNothing();
  // }
    // 3. Standalone "ct1" product (for Custom Your Design orders & reviews FK)
  await db
    .insert(products)
    .values({
      id: "ct1",
      code: "JF-CT-1501",
      name: "Custom T-Shirt Design",
      family: "customisable",
      section: "Custom Your Design",
      category: "custom-tshirt",
      price: 599,
      mrp: 899,
      material: "180 GSM Premium Dry-Fit Polyester",
      description: "Upload your own design and we print it on a premium dry-fit jersey.",
      isExclusiveTopWear: false,
      active: true,
      demo: false,
    })
    .onConflictDoNothing();

  // 4. Custom Design Options
  const designOpts = [
    { id: "front-printed-jersey", name: "Front Printed Jersey", price: 599, description: "Your artwork printed on the front of the jersey." },
    { id: "front-back-printed-jersey", name: "Front & Back Printed Jersey", price: 749, description: "Custom artwork printed on both sides." },
    { id: "all-over-print-jersey", name: "All Over Print Jersey", price: 899, description: "Full-coverage custom jersey design." },
  ];
  for (const opt of designOpts) {
    await db.insert(customDesignOptions).values(opt).onConflictDoNothing();
  }
  console.log(`Admin ready: ${adminEmail}`);
  console.log("Categories & subcategories seeded.");
  console.log("Seeding complete!");
}

if (process.argv[1]?.includes("seed.ts")) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Seeding failed:", err);
      process.exit(1);
    });
}