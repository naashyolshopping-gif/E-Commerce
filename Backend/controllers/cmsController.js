import asyncHandler from "express-async-handler";
import Page from "../models/Page.js";
import Faq from "../models/Faq.js";
import Blog from "../models/Blog.js";
import BlogCategory from "../models/BlogCategory.js";
import cacheService, { CACHE_TTLS, normalizeCacheKey } from "../services/cacheService.js";

let defaultPagesEnsured = false;

const DEFAULT_CMS_PAGES = [
  {
    slug: "shipping-info",
    title: "Shipping Information",
    metaTitle: "Shipping Information | NAASHYOL",
    metaDescription:
      "Fast, reliable shipping across the UAE and GCC with real-time order tracking and insured delivery options.",
    status: "Published",
    showBanner: true,
    bannerTitle: "Free Standard Shipping",
    bannerSubtitle: "On all eligible orders over AED 100 across the UAE",
    content: `## Free Standard Shipping
Enjoy **Free Standard Shipping** on all eligible orders over **AED 100** across the United Arab Emirates.

## Shipping Methods & Rates
- **Standard Delivery (AED 10.00 | Free over AED 100):** 2–4 business days across Dubai, Abu Dhabi, Sharjah, and all Emirates with full tracking included.
- **Express Delivery (AED 25.00 | Free over AED 250):** 1–2 business days with priority warehouse dispatch and real-time SMS/email notifications.
- **Same-Day / Next-Day Delivery (AED 45.00):** Available in major UAE cities for orders placed before 12:00 PM GST.

## Estimated Delivery Times by Region
- **Dubai & Sharjah:** Standard 1–2 days | Express Next Day
- **Abu Dhabi, Ajman, Fujairah, RAK & UAQ:** Standard 2–4 days | Express 1–2 days
- **GCC Countries (Saudi Arabia, Oman, Kuwait, Bahrain, Qatar):** Standard 4–7 business days | Express 2–4 business days

## Order Processing
All orders are processed within 24 hours on business days (Monday through Saturday). Orders placed on Sundays or UAE public holidays are processed on the next business day. Once your order ships, you will receive a confirmation with a live tracking number.

## Package Tracking
Track your shipment anytime from **My Orders** or our **Track Order** page using your Order ID or tracking number.

## Important Delivery Information
- Please verify your delivery address and active mobile number before checkout so our courier partner can coordinate drop-off smoothly.
- Orders cannot be rerouted once dispatched from our fulfillment warehouse.
- For international/GCC deliveries, customs duties or import taxes (if applicable) are determined by the destination country.
- If your shipment shows as delivered but has not arrived, please contact our support team within 48 hours.`,
  },
  {
    slug: "returns-refunds",
    title: "Returns & Refunds",
    metaTitle: "Returns & Refunds Policy | NAASHYOL",
    metaDescription:
      "Hassle-free 30-day returns, easy exchanges, and fast refunds on eligible NAASHYOL purchases.",
    status: "Published",
    showFaqs: true,
    faqs: [
      {
        question: "How does the return policy work?",
        answer:
          "We offer a 30-day return policy for most items. Products must be unused, in original packaging, and with all tags attached. Returns can be initiated directly from your Orders page or Return & Refund section with free courier pickup.",
      },
      {
        question: "When will I receive my refund?",
        answer:
          "Refunds are processed within 2–3 business days after we receive and inspect your return. It may take an additional 5–7 business days for the refund to appear in your account, depending on your bank.",
      },
    ],
    content: `## 30-Day Return Policy
We want you to be completely satisfied with every purchase on NAASHYOL. Eligible items can be returned within **30 days of delivery** in their original, unused condition with all tags and packaging intact.

## How to Return an Item
- **Step 1 — Initiate Return:** Log into your account, open **My Orders**, select the delivered order, and submit a return request with your reason.
- **Step 2 — Approval & Pickup:** Once approved by our team, our courier partner will schedule pickup from your doorstep.
- **Step 3 — Quality Inspection:** After reaching our warehouse, items undergo a quick quality check within 1–2 business days.
- **Step 4 — Receive Refund:** Approved refunds are issued within 5–7 business days to your original payment method or instantly as Store Credit.

## Eligible vs. Non-Eligible Items
### Eligible for Return
- Unused items in original condition with original packaging and all original tags attached
- Items returned within 30 days of delivery
- Defective, damaged, or incorrectly shipped items (100% free return shipping)

### Not Eligible for Return
- Personalized or custom-made products
- Opened beauty products, perfumes, or cosmetics
- Intimate apparel and swimwear for hygiene reasons
- Perishable goods, digital downloads, gift cards, and items marked as Final Sale

## Refund Options
- **Original Payment Method (5–7 business days):** Credited directly back to your Visa, MasterCard, or original payment channel.
- **Store Credit (Instant):** Fast credit to your NAASHYOL wallet for immediate reuse on your next order.
- **Bank Transfer (3–5 business days):** Available for Cash on Delivery (COD) orders upon verification.

## Exchanges & Disputes
Need a different size or color? Initiate a return or contact our support team for quick exchange assistance. If a return request is rejected and you believe there was an error, you may submit a **Dispute / Appeal** with photo proof directly from this page.`,
  },
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    metaTitle: "Privacy Policy | NAASHYOL",
    metaDescription:
      "Learn how NAASHYOL collects, uses, stores, and protects your personal information when you shop with us.",
    status: "Published",
    content: `## Overview
This Privacy Policy explains how **NAASHYOL** ("we," "us," or "our") collects, uses, shares, and safeguards your personal information when you visit our website or make a purchase. By using our services, you agree to the practices described in this policy.

## Information We Collect
- **Personal & Account Details:** Your name, phone number, email address, shipping and billing addresses, and account credentials when you register or place an order.
- **Order & Payment Information:** Purchase history, return requests, and transaction metadata. Payment card details are handled securely through PCI-DSS compliant payment processors — we do not store full card numbers on our servers.
- **Device & Usage Data:** Browser type, IP address, pages visited, search queries, and interaction analytics used to improve site performance and personalization.

## How We Use Your Information
- Process, fulfill, deliver, and provide live tracking updates for your orders
- Verify your identity during registration, login, and password recovery (including WhatsApp/OTP verification)
- Provide customer support, manage returns/refunds, and resolve disputes
- Prevent fraud, unauthorized access, and abuse of coupons or referral programs
- Send promotional offers or newsletters only where you have opted in (you may opt out anytime)

## Information Sharing
We **never sell** your personal information. We only share necessary data with trusted partners such as logistics/delivery couriers, payment gateways, cloud hosting providers, and legal authorities when strictly required by applicable law.

## Cookies & Tracking Technologies
We use essential cookies to keep your cart and login session working, alongside optional analytics cookies to improve your shopping experience. You can manage or disable cookies through your browser settings at any time.

## Data Security & Retention
All data transmitted between your browser and NAASHYOL is protected using industry-standard HTTPS/SSL encryption. We retain personal data only for as long as needed to deliver our services, maintain order records, or comply with UAE legal obligations.

## Your Rights & Choices
- Access, review, or update your profile and saved addresses anytime from **My Account**
- Request deletion of your account or personal data by contacting our privacy team
- Unsubscribe from marketing notifications at any time

## Contact Us About Privacy
If you have questions or requests regarding your personal data, please contact our Privacy Team:
- **Email:** support@naashyol.com
- **Address:** Boulevard Plaza Tower 1, Downtown Dubai, United Arab Emirates`,
  },
  {
    slug: "terms-conditions",
    title: "Terms & Conditions",
    metaTitle: "Terms & Conditions | NAASHYOL",
    metaDescription:
      "Read the Terms & Conditions governing your access to and purchases on the NAASHYOL platform.",
    status: "Published",
    showNotice: true,
    noticeTitle: "Important Notice",
    noticeContent:
      "These Terms and Conditions constitute a legally binding agreement between you and NAASHYOL. By using our website or placing an order, you acknowledge that you have read, understood, and agree to be bound by these terms.",
    content: `## Acceptance of Terms
By accessing or using the **NAASHYOL** website and services, you agree to be bound by these Terms & Conditions and our Privacy Policy. If you do not agree, please discontinue use of our services. We reserve the right to update these terms at any time; continued use constitutes acceptance of the revised terms.

## Accounts & Eligibility
- You must be at least 18 years old (or shopping with parental/guardian supervision) to create an account and place orders.
- You are responsible for maintaining the confidentiality of your login credentials and for all activity under your account.
- You agree not to misuse the platform, attempt unauthorized access, submit fraudulent orders, or abuse referral and promotional programs.

## Products, Pricing & Orders
- **Product Descriptions:** We strive to ensure all product specifications, weights, images, and prices are accurate. Slight color variations may occur depending on screen settings.
- **Pricing & Currency:** All prices are listed in **UAE Dirhams (AED)** and include applicable VAT where stated. We reserve the right to correct pricing errors or cancel orders affected by system or stock inaccuracies.
- **Order Acceptance:** Order confirmation does not guarantee fulfillment until stock and payment verification are completed.
- **Payments:** We accept major credit/debit cards, digital wallets, and Cash on Delivery (COD) for eligible regions.

## Shipping, Returns & Refunds
- Delivery timelines are estimates and may vary due to carrier schedules, public holidays, or customs clearance.
- Returns, exchanges, and refunds are governed by our **Returns & Refunds Policy**.

## Intellectual Property
All content on NAASHYOL — including branding, logos, graphics, text, and software — is the property of NAASHYOL or its licensors and may not be copied, redistributed, or reproduced without written permission.

## Limitation of Liability
To the fullest extent permitted by law, NAASHYOL is not liable for indirect, incidental, or consequential damages arising from your use of the website. Our total liability for any claim relating to an order shall not exceed the amount paid for that order.

## Governing Law & Dispute Resolution
These Terms & Conditions are governed by the laws of the **United Arab Emirates**. Any disputes shall first be addressed in good faith with our customer support team before formal resolution in the competent courts of Dubai, UAE.

## Questions About These Terms?
- **Email:** support@naashyol.com
- **Address:** Boulevard Plaza Tower 1, Downtown Dubai, United Arab Emirates`,
  },
];

const ensureDefaultPages = async () => {
  if (defaultPagesEnsured) return;
  try {
    for (const defaultPage of DEFAULT_CMS_PAGES) {
      const existingLean = await Page.findOne({ slug: defaultPage.slug }).lean();
      if (!existingLean) {
        await Page.create(defaultPage);
      } else {
        // Backfill newly introduced editable sections ONLY if those keys do not yet exist in MongoDB
        const patch = {};
        if (defaultPage.slug === "shipping-info" && existingLean.bannerTitle === undefined && existingLean.bannerSubtitle === undefined) {
          patch.showBanner = true;
          patch.bannerTitle = defaultPage.bannerTitle;
          patch.bannerSubtitle = defaultPage.bannerSubtitle;
        }
        if (defaultPage.slug === "terms-conditions" && existingLean.noticeTitle === undefined && existingLean.noticeContent === undefined) {
          patch.showNotice = true;
          patch.noticeTitle = defaultPage.noticeTitle;
          patch.noticeContent = defaultPage.noticeContent;
        }
        if (defaultPage.slug === "returns-refunds" && existingLean.faqs === undefined) {
          patch.showFaqs = true;
          patch.faqs = defaultPage.faqs;
        }
        if (Object.keys(patch).length > 0) {
          await Page.updateOne({ _id: existingLean._id }, { $set: patch });
        }
      }
    }
    defaultPagesEnsured = true;
  } catch (err) {
    console.warn("[CMS] ensureDefaultPages notice:", err.message);
  }
};

// --- PAGES ---
export const getPages = asyncHandler(async (req, res) => {
  const { value: pages, cacheStatus } = await cacheService.getOrSet(
    "cms",
    "pages_all",
    async () => {
      await ensureDefaultPages();
      return Page.find().sort({ createdAt: 1 }).lean();
    },
    CACHE_TTLS.homepage
  );
  res.setHeader("X-Cache", cacheStatus);
  res.json(pages);
});

export const getPageBySlug = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || "").trim().toLowerCase();
  const { value: page, cacheStatus } = await cacheService.getOrSet(
    "cms",
    `page:${slug}`,
    async () => {
      if (DEFAULT_CMS_PAGES.some((p) => p.slug === slug)) {
        await ensureDefaultPages();
      }
      return Page.findOne({ slug }).lean();
    },
    CACHE_TTLS.homepage
  );
  if (!page) {
    res.status(404);
    throw new Error("Page not found");
  }
  res.setHeader("X-Cache", cacheStatus);
  res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
  res.json(page);
});

export const createPage = asyncHandler(async (req, res) => {
  const { title, slug, content, status, metaTitle, metaDescription } = req.body;
  const pageSlug = slug || title.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  const existing = await Page.findOne({ slug: pageSlug });
  if (existing) {
    res.status(400);
    throw new Error("Page with this slug already exists");
  }

  const page = await Page.create({
    title,
    slug: pageSlug,
    content,
    status: status || "Published",
    metaTitle,
    metaDescription,
  });
  cacheService.invalidateNamespace("cms");
  res.status(201).json(page);
});

export const updatePage = asyncHandler(async (req, res) => {
  const page = await Page.findById(req.params.id);
  if (!page) {
    res.status(404);
    throw new Error("Page not found");
  }

  const updatePayload = { ...req.body };
  if (Array.isArray(updatePayload.faqs)) {
    updatePayload.faqs = updatePayload.faqs
      .map((f) => ({
        question: String(f?.question || "").trim(),
        answer: String(f?.answer || "").trim(),
      }))
      .filter((f) => f.question || f.answer);
  }

  Object.assign(page, updatePayload);
  if (Array.isArray(updatePayload.faqs)) {
    page.markModified("faqs");
  }
  await page.save();
  cacheService.invalidateNamespace("cms");
  res.json(page);
});

export const deletePage = asyncHandler(async (req, res) => {
  const page = await Page.findById(req.params.id);
  if (!page) {
    res.status(404);
    throw new Error("Page not found");
  }
  await page.deleteOne();
  cacheService.invalidateNamespace("cms");
  res.json({ message: "Page removed" });
});

// --- FAQS ---
export const getFaqs = asyncHandler(async (req, res) => {
  const isAdmin =
    req.query.admin === "true" ||
    (req.user && (req.user.role === "admin" || req.user.role === "superadmin" || req.user.role === "ghost_admin"));

  const cacheKey = normalizeCacheKey({
    kind: "faqs",
    admin: isAdmin ? "1" : "0",
    category: req.query.category || "",
    subcategory: req.query.subcategory || "",
  });

  const { value: faqs, cacheStatus } = await cacheService.getOrSet(
    "cms",
    cacheKey,
    async () => {
      const query = {};
      if (req.query.category && req.query.category !== "All") {
        query.category = { $regex: new RegExp(`^${req.query.category.trim()}$`, "i") };
      }
      if (req.query.subcategory && req.query.subcategory !== "All") {
        query.subcategory = { $regex: new RegExp(`^${req.query.subcategory.trim()}$`, "i") };
      }
      const list = await Faq.find(query).sort({ createdAt: -1 }).lean();
      if (!isAdmin) {
        return list.filter((f) => String(f.status || "Active").toLowerCase() === "active");
      }
      return list;
    },
    CACHE_TTLS.homepage
  );

  res.setHeader("X-Cache", cacheStatus);
  if (!isAdmin) {
    res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
  }
  res.json(faqs);
});

export const createFaq = asyncHandler(async (req, res) => {
  const { question, answer, category, subcategory, status } = req.body;
  if (!question || !question.trim() || !answer || !answer.trim()) {
    return res.status(400).json({ message: "Question and answer are required" });
  }
  const faq = await Faq.create({
    question: question.trim(),
    answer: answer.trim(),
    category: (category || "Orders & Shipping").trim(),
    subcategory: (subcategory || "").trim(),
    status: status || "Active",
  });
  cacheService.invalidateNamespace("cms");
  res.status(201).json(faq);
});

export const updateFaq = asyncHandler(async (req, res) => {
  const faq = await Faq.findById(req.params.id);
  if (!faq) {
    res.status(404);
    throw new Error("FAQ not found");
  }
  const { question, answer, category, subcategory, status, isActive } = req.body || {};
  if (question !== undefined) faq.question = String(question).trim();
  if (answer !== undefined) faq.answer = String(answer).trim();
  if (category !== undefined) faq.category = String(category).trim() || "General";
  if (subcategory !== undefined) faq.subcategory = String(subcategory).trim();
  if (status !== undefined) {
    faq.status = String(status).toLowerCase() === "inactive" ? "Inactive" : "Active";
  } else if (isActive !== undefined) {
    faq.status = isActive ? "Active" : "Inactive";
  }
  await faq.save();
  cacheService.invalidateNamespace("cms");
  res.json(faq);
});

export const deleteFaq = asyncHandler(async (req, res) => {
  const faq = await Faq.findById(req.params.id);
  if (!faq) {
    res.status(404);
    throw new Error("FAQ not found");
  }
  await faq.deleteOne();
  cacheService.invalidateNamespace("cms");
  res.json({ message: "FAQ removed" });
});

// --- BLOG CATEGORIES ---
export const getBlogCategories = asyncHandler(async (req, res) => {
  const { value: categories, cacheStatus } = await cacheService.getOrSet(
    "cms",
    "blog_categories",
    async () => BlogCategory.find().sort({ name: 1 }).lean(),
    CACHE_TTLS.categories
  );
  res.setHeader("X-Cache", cacheStatus);
  res.json(categories);
});

export const createBlogCategory = asyncHandler(async (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ message: "Category name is required" });
  }
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const existing = await BlogCategory.findOne({
    $or: [{ name: { $regex: new RegExp(`^${name.trim()}$`, "i") } }, { slug }],
  });
  if (existing) {
    return res.status(400).json({ message: "Blog category already exists" });
  }
  const category = await BlogCategory.create({ name: name.trim(), slug });
  cacheService.invalidateNamespace("cms");
  res.status(201).json(category);
});

export const deleteBlogCategory = asyncHandler(async (req, res) => {
  const category = await BlogCategory.findById(req.params.id);
  if (!category) {
    res.status(404);
    throw new Error("Category not found");
  }
  await category.deleteOne();
  cacheService.invalidateNamespace("cms");
  res.json({ message: "Category deleted" });
});

// --- BLOGS ---
export const getBlogs = asyncHandler(async (req, res) => {
  const { value: blogs, cacheStatus } = await cacheService.getOrSet(
    "cms",
    "blogs_all",
    async () => Blog.find().sort({ createdAt: -1 }).lean(),
    CACHE_TTLS.homepage
  );
  res.setHeader("X-Cache", cacheStatus);
  res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
  res.json(blogs);
});

export const getBlogBySlug = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || "").trim();
  const { value: blog, cacheStatus } = await cacheService.getOrSet(
    "cms",
    `blog:${slug}`,
    async () => Blog.findOne({ slug }).lean(),
    CACHE_TTLS.homepage
  );
  if (!blog) {
    res.status(404);
    throw new Error("Blog post not found");
  }
  res.setHeader("X-Cache", cacheStatus);
  res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
  res.json(blog);
});

export const createBlog = asyncHandler(async (req, res) => {
  const { title, slug, content, author, image, category, status } = req.body;
  const blogSlug = slug || title.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  const blog = await Blog.create({
    title,
    slug: blogSlug,
    content,
    author: author || "Admin",
    image,
    category,
    status: status || "Published",
  });
  cacheService.invalidateNamespace("cms");
  res.status(201).json(blog);
});

export const updateBlog = asyncHandler(async (req, res) => {
  const blog = await Blog.findById(req.params.id);
  if (!blog) {
    res.status(404);
    throw new Error("Blog post not found");
  }
  Object.assign(blog, req.body);
  await blog.save();
  cacheService.invalidateNamespace("cms");
  res.json(blog);
});

export const deleteBlog = asyncHandler(async (req, res) => {
  const blog = await Blog.findById(req.params.id);
  if (!blog) {
    res.status(404);
    throw new Error("Blog post not found");
  }
  await blog.deleteOne();
  cacheService.invalidateNamespace("cms");
  res.json({ message: "Blog post removed" });
});
