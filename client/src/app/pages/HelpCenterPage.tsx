import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Phone,
  Mail,
  Clock,
  Send,
  User as UserIcon,
  ShieldCheck,
  ArrowLeft,
  PlusCircle,
  MessageSquare,
  AlertCircle,
  CheckCircle2,
  Paperclip,
} from "lucide-react";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { cmsApi, supportTicketsApi, uploadApi, settingsApi } from "@/services/api";
import { validateUserImageFile, ALLOWED_USER_IMAGE_ACCEPT, MAX_USER_IMAGE_SIZE_MB } from "@/utils/imageUploadValidation";
import { useAuth } from "../contexts/AuthContext";
import { useSocket } from "../contexts/SocketContext";
import { SOCKET_EVENTS } from "@/constants/socketEvents";
import { toast } from "sonner";

export function HelpCenterPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { subscribe } = useSocket();
  const [supportEmail, setSupportEmail] = useState("support@NAASHYOL.com");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null);

  // Tickets & Chat State
  const [userTickets, setUserTickets] = useState<any[]>([]);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [chatModalOpen, setChatModalOpen] = useState(false);
  const [chatView, setChatView] = useState<"chat" | "history" | "new">("chat");
  const [replyInput, setReplyInput] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [attachedImage, setAttachedImage] = useState<string>("");
  const [uploadingImage, setUploadingImage] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketMessage, setTicketMessage] = useState("");
  const [sendingTicket, setSendingTicket] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [tutorialsModalOpen, setTutorialsModalOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const categories = [
    {
      title: "Orders & Shipping",
      icon: "📦",
      topics: ["Track my order", "Shipping options", "Delivery times", "Order status"],
    },
    {
      title: "Returns & Refunds",
      icon: "↩️",
      topics: ["Return policy", "Refund process", "Exchange items", "Return shipping"],
    },
    {
      title: "Payment & Pricing",
      icon: "💳",
      topics: ["Payment methods", "Pricing info", "Coupons & discounts", "Billing issues"],
    },
    {
      title: "Account & Security",
      icon: "🔐",
      topics: ["Reset password", "Account settings", "Security tips", "Privacy settings"],
    },
    {
      title: "Products",
      icon: "🛍️",
      topics: ["Product info", "Size guides", "Product care", "Availability"],
    },
    {
      title: "Technical Support",
      icon: "⚙️",
      topics: ["Website issues", "App support", "Browser compatibility", "Mobile app"],
    },
  ];

  const defaultFaqs = [
    {
      question: "How do I track my order?",
      answer: "You can track your order by logging into your account and visiting the 'My Orders' section. Click on any order to view detailed tracking information. You'll also receive tracking updates via email and SMS.",
      category: "Orders & Shipping",
      subcategory: "Track my order",
    },
    {
      question: "How does the return policy work ?",
      answer: "We offer a 30-day return policy for most items. Products must be unused, in original packaging, and with all tags attached. Returns can be initiated directly from your Orders page or Return & Refund section with free courier pickup.",
      category: "Returns & Refunds",
      subcategory: "Return policy",
    },
    {
      question: "What is your return policy?",
      answer: "We offer a 30-day return policy for most items. Products must be unused, in original packaging, and with all tags attached. Some items like personalized products, intimate apparel, and perishables are non-returnable.",
      category: "Returns & Refunds",
      subcategory: "Return policy",
    },
    {
      question: "How long does shipping take?",
      answer: "Standard shipping typically takes 2-4 business days across the UAE. Express shipping takes 1-2 business days. Free shipping is available on qualifying orders.",
      category: "Orders & Shipping",
      subcategory: "Shipping options",
    },
    {
      question: "What payment methods do you accept?",
      answer: "We accept all major credit cards (Visa, Mastercard, American Express), Apple Pay, Google Pay, and Cash on Delivery (COD). All transactions are secured with SSL encryption.",
      category: "Payment & Pricing",
      subcategory: "Payment methods",
    },
    {
      question: "How do I apply a coupon code?",
      answer: "Enter your coupon code at checkout in the 'Promo Code' field and click 'Apply'. The discount will be reflected in your order total. Only one coupon code can be used per order.",
      category: "Payment & Pricing",
      subcategory: "Coupons & discounts",
    },
    {
      question: "Can I change or cancel my order?",
      answer: "Orders can be modified or cancelled within 24 hours of placement directly from your account or by contacting support before the order enters processing.",
      category: "Orders & Shipping",
      subcategory: "Order status",
    },
    {
      question: "How do I reset my password?",
      answer: "Click 'Forgot Password' on the login page. Enter your email address or phone number, and we'll send you a password reset link or verification code.",
      category: "Account & Security",
      subcategory: "Reset password",
    },
    {
      question: "How can I check product availability?",
      answer: "Live product availability and warehouse stock levels are displayed in real-time on every product page and variant selector.",
      category: "Products",
      subcategory: "Availability",
    },
  ];

  const [faqs, setFaqs] = useState<Array<{ question: string; answer: string; category?: string; subcategory?: string }>>(defaultFaqs);

  // Load CMS FAQs
  useEffect(() => {
    cmsApi
      .getFaqs()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setFaqs(data.map((f: any) => ({
            question: f.question,
            answer: f.answer,
            category: f.category || "",
            subcategory: f.subcategory || "",
          })));
        }
      })
      .catch((err) => console.error("CMS FAQs load error:", err));
  }, []);

  // Fetch User's Tickets & Unread Count
  const loadTickets = async (autoSelectLatest = false) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token && !user) return;

    try {
      const tickets = await supportTicketsApi.myTickets();
      if (Array.isArray(tickets)) {
        setUserTickets(tickets);
        const totalUnread = tickets.reduce((acc, t) => acc + (t.unreadCountUser || 0), 0);
        setUnreadCount(totalUnread);

        if (tickets.length > 0) {
          setActiveTicketId((prev) => {
            if (prev && tickets.some((t) => t._id === prev)) return prev;
            return autoSelectLatest ? tickets[0]._id : prev || tickets[0]._id;
          });
        }
      }
    } catch (err) {
      console.error("Failed to load user support tickets:", err);
    }
  };

  useEffect(() => {
    loadTickets(true);

    const onMessageSent = () => loadTickets(false);
    const onMessageRead = () => loadTickets(false);
    window.addEventListener("support_message_sent", onMessageSent);
    window.addEventListener("support_message_read", onMessageRead);

    return () => {
      window.removeEventListener("support_message_sent", onMessageSent);
      window.removeEventListener("support_message_read", onMessageRead);
    };
  }, [user]);

  useEffect(() => {
    settingsApi
      .get()
      .then((s: any) => {
        if (s?.supportEmail) setSupportEmail(s.supportEmail);
      })
      .catch(() => { });
  }, []);

  // Real-time Socket.IO listener for instant support replies
  useEffect(() => {
    const unsubMsg = subscribe(SOCKET_EVENTS.SUPPORT_MESSAGE_RECEIVED, (payload: any) => {
      const ticket = payload?.ticket || payload;
      if (!ticket?._id) return;
      setUserTickets((prev) => {
        const exists = prev.some((t) => t._id === ticket._id);
        const next = exists ? prev.map((t) => (t._id === ticket._id ? ticket : t)) : [ticket, ...prev];
        setUnreadCount(next.reduce((acc, t) => acc + (t.unreadCountUser || 0), 0));
        return next;
      });
    });

    const unsubUpdated = subscribe(SOCKET_EVENTS.SUPPORT_TICKET_UPDATED, (ticket: any) => {
      if (!ticket?._id) return;
      setUserTickets((prev) => prev.map((t) => (t._id === ticket._id ? ticket : t)));
    });

    return () => {
      unsubMsg();
      unsubUpdated();
    };
  }, [subscribe]);

  // Polling fallback when chat modal is open
  useEffect(() => {
    if (!chatModalOpen) return;
    loadTickets(false);
    const interval = setInterval(() => {
      loadTickets(false);
    }, 10000);
    return () => clearInterval(interval);
  }, [chatModalOpen]);

  // Scroll to bottom of message thread
  const activeTicket = userTickets.find((t) => t._id === activeTicketId) || userTickets[0] || null;

  useEffect(() => {
    if (chatModalOpen && chatView === "chat" && activeTicket) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      // If there are unread messages from admin on this ticket, mark them read
      if (activeTicket.unreadCountUser > 0) {
        supportTicketsApi.markRead(activeTicket._id).then(() => {
          window.dispatchEvent(new Event("support_message_read"));
          setUserTickets((prev) =>
            prev.map((t) => (t._id === activeTicket._id ? { ...t, unreadCountUser: 0 } : t))
          );
          setUnreadCount((prev) => Math.max(0, prev - activeTicket.unreadCountUser));
        }).catch(() => { });
      }
    }
  }, [chatModalOpen, chatView, activeTicketId, activeTicket?.messages?.length]);

  const contactOptions = [
    {
      icon: MessageCircle,
      title: "Live Chat",
      description: "Chat with our support team",
      availability: "Mon-Fri, 9AM-6PM EST",
      action: "Start Chat",
      color: "text-blue-600 dark:text-blue-400",
    },
    {
      icon: Phone,
      title: "Phone Support",
      description: "Call us at 1-800-NAASHYOL",
      availability: "Mon-Fri, 9AM-8PM EST",
      action: "Call Now",
      color: "text-green-600 dark:text-green-400",
    },
    {
      icon: Mail,
      title: "Email Support",
      description: supportEmail,
      availability: "Response within 24 hours",
      action: "Send Email",
      color: "text-purple-600 dark:text-purple-400",
    },
  ];

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(null);

  const filteredFaqs = faqs.filter((faq) => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      faq.question.toLowerCase().includes(q) ||
      faq.answer.toLowerCase().includes(q) ||
      (faq.category || "").toLowerCase().includes(q) ||
      (faq.subcategory || "").toLowerCase().includes(q);

    if (!matchesSearch) return false;

    if (selectedCategory) {
      const catLower = selectedCategory.toLowerCase();
      const faqCat = (faq.category || "").toLowerCase();
      const matchesCat =
        faqCat === catLower ||
        (catLower.includes("order") && (faqCat.includes("order") || faqCat.includes("shipping"))) ||
        (catLower.includes("return") && (faqCat.includes("return") || faqCat.includes("refund"))) ||
        (catLower.includes("payment") && (faqCat.includes("payment") || faqCat.includes("pricing"))) ||
        (catLower.includes("account") && (faqCat.includes("account") || faqCat.includes("security"))) ||
        (catLower.includes("product") && faqCat.includes("product")) ||
        (catLower.includes("technical") && faqCat.includes("technical"));

      if (!matchesCat) return false;
    }

    if (selectedSubcategory) {
      const subLower = selectedSubcategory.toLowerCase();
      const faqSub = (faq.subcategory || "").toLowerCase();
      if (faqSub) {
        if (faqSub !== subLower && !faqSub.includes(subLower) && !subLower.includes(faqSub)) {
          return false;
        }
      } else {
        const matchesTopic =
          faq.question.toLowerCase().includes(subLower) ||
          faq.answer.toLowerCase().includes(subLower);
        if (!matchesTopic) return false;
      }
    }

    return true;
  });

  const handleOpenLiveChat = (presetSubject?: string) => {
    setChatModalOpen(true);
    if (presetSubject) {
      setTicketSubject(presetSubject);
    }
    if (userTickets.length > 0) {
      if (presetSubject) {
        // Check if an existing ticket matches this subject
        const match = userTickets.find((t) =>
          (t.subject || "").toLowerCase().includes(presetSubject.toLowerCase())
        );
        if (match) {
          setActiveTicketId(match._id);
          setChatView("chat");
        } else {
          setChatView("new");
        }
      } else {
        setChatView("chat");
      }
    } else {
      setChatView("new");
    }
  };

  const handleTopicClick = (topic: string, catTitle: string) => {
    setSelectedCategory(catTitle);
    setSelectedSubcategory(topic);
    setSearchQuery("");
    scrollToFaqs();
  };

  const scrollToFaqs = () => {
    document.getElementById("faqs-section")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleContactAction = (action: string) => {
    if (action === "Start Chat") {
      handleOpenLiveChat();
    } else if (action === "Call Now") {
      window.location.href = "tel:18006227496";
    } else if (action === "Send Email") {
      window.location.href = `mailto:${supportEmail}?subject=Customer%20Support%20Inquiry`;
    }
  };

  // Create brand new ticket
  const handleCreateNewTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim() || sendingTicket) {
      toast.error("Please provide both subject and message");
      return;
    }
    setSendingTicket(true);
    try {
      const created = await supportTicketsApi.create({
        subject: ticketSubject.trim(),
        message: ticketMessage.trim(),
        priority: "medium",
      });
      toast.success("Support ticket initiated!", {
        description: "Our support agents will respond shortly.",
      });
      setTicketSubject("");
      setTicketMessage("");
      setUserTickets((prev) => [created, ...prev]);
      setActiveTicketId(created._id);
      setChatView("chat");
      window.dispatchEvent(new Event("support_message_sent"));
    } catch (err: any) {
      toast.error("Failed to submit ticket: " + (err.message || "Error"));
    } finally {
      setSendingTicket(false);
    }
  };

  const handleClientImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateUserImageFile(file);
    if (!validation.valid) {
      toast.error(validation.error || `Image file size should not exceed ${MAX_USER_IMAGE_SIZE_MB}MB`);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setUploadingImage(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      try {
        const res = await uploadApi.uploadBase64({ image: base64, folder: "support" });
        setAttachedImage(res.url || base64);
        toast.success("Image attached successfully!");
      } catch {
        setAttachedImage(base64);
        toast.success("Image attached!");
      }
    } catch (err: any) {
      toast.error("Failed to read image: " + (err.message || "Error"));
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Send message on active ticket
  const handleSendReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if ((!replyInput.trim() && !attachedImage) || sendingReply || !activeTicket) return;

    const msg = replyInput.trim();
    setSendingReply(true);
    try {
      const updated = await supportTicketsApi.sendMessage(activeTicket._id, msg, attachedImage);
      setReplyInput("");
      setAttachedImage("");
      setUserTickets((prev) =>
        prev.map((t) => (t._id === updated._id ? updated : t))
      );
      window.dispatchEvent(new Event("support_message_sent"));
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 50);
    } catch (err: any) {
      toast.error("Failed to send message: " + (err.message || "Error"));
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-orange-50 dark:bg-transparent dark:from-transparent dark:via-transparent dark:to-transparent pb-24 md:pb-0">
      {/* Hero Header with Glassmorphic Effect */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-[var(--primary-color)] to-orange-600 dark:from-orange-600 dark:to-orange-800"></div>
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxwYXRoIGQ9Ik0zNiAxOGMzLjMxNCAwIDYgMi42ODYgNiA2cy0yLjY4NiA2LTYgNi02LTIuNjg2LTYtNiAyLjY4Ni02IDYtNnptLTEyIDEyYzMuMzE0IDAgNiAyLjY4NiA2IDZzLTIuNjg2IDYtNiA2LTYtMi42ODYtNi02IDIuNjg2LTYgNi02eiIgZmlsbD0iI2ZmZiIgZmlsbC1vcGFjaXR5PSIuMDUiLz48L2c+PC9zdmc+')] opacity-30"></div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
          <div className="text-center max-w-3xl mx-auto">
            <h1 className="text-3xl md:text-5xl font-bold mb-4 text-inverse drop-shadow-lg">How can we help you?</h1>
            <p className="text-base md:text-lg text-inverse/90 mb-8">
              Search our help center, chat with our support team, or browse categories below
            </p>
            <div className="relative max-w-2xl mx-auto">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search for answers, orders, returns, payments..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-12 pr-10 h-14 text-base sm:text-lg bg-background dark:bg-card border-0 text-foreground shadow-lg rounded-2xl"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-sm font-semibold"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Categories */}
        <div className="mb-16">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-2xl font-bold text-foreground">
                Browse by Category
              </h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                Click any topic to view corresponding help articles or start live assistance
              </p>
            </div>
            {selectedCategory && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedCategory(null);
                  setSearchQuery("");
                }}
                className="text-xs"
              >
                Clear Category Filter ✕
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {categories.map((category, index) => (
              <Card
                key={index}
                onClick={() => {
                  setSelectedCategory(category.title);
                  scrollToFaqs();
                }}
                className={`p-6 hover:shadow-xl transition-all duration-300 cursor-pointer rounded-2xl border-2 ${selectedCategory === category.title
                    ? "border-[var(--primary-color)] bg-[var(--primary-color)]/5"
                    : "hover:border-[var(--primary-color)]/40"
                  }`}
              >
                <div className="text-4xl mb-4">{category.icon}</div>
                <h3 className="text-lg font-bold text-foreground mb-3 flex items-center justify-between">
                  <span>{category.title}</span>
                  <span className="text-xs text-[var(--primary-color)] font-semibold">View articles →</span>
                </h3>
                <ul className="space-y-2.5">
                  {category.topics.map((topic, topicIndex) => {
                    const isWebsiteIssue =
                      topic.toLowerCase().includes("website issue") ||
                      topic.toLowerCase().includes("website issues");
                    return (
                      <li
                        key={topicIndex}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTopicClick(topic, category.title);
                        }}
                        className="text-sm text-muted-foreground hover:text-[var(--primary-color)] font-medium transition-colors cursor-pointer flex items-center justify-between group"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-[var(--primary-color)] group-hover:translate-x-0.5 transition-transform">•</span>
                          <span className="group-hover:underline">{topic}</span>
                        </div>
                        {isWebsiteIssue && unreadCount > 0 && (
                          <span className="inline-flex items-center justify-center px-2 py-0.5 text-[10px] font-bold bg-orange-500 text-white rounded-full animate-pulse shadow-sm">
                            {unreadCount} new
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            ))}
          </div>
        </div>

        {/* FAQs Section */}
        <div id="faqs-section" className="mb-16 scroll-mt-24">
          <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
            <div>
              <h2 className="text-2xl font-bold text-foreground">
                Frequently Asked Questions
              </h2>
              {(selectedCategory || selectedSubcategory) && (
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <span className="text-xs text-muted-foreground font-medium">Filtering by:</span>
                  {selectedCategory && (
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800">
                      {selectedCategory}
                    </span>
                  )}
                  {selectedSubcategory && (
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      {selectedSubcategory}
                    </span>
                  )}
                  <button
                    onClick={() => {
                      setSelectedCategory(null);
                      setSelectedSubcategory(null);
                      setSearchQuery("");
                    }}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground underline ml-1 cursor-pointer"
                  >
                    Clear Filter ✕
                  </button>
                </div>
              )}
            </div>
            <span className="text-sm text-muted-foreground font-medium">
              {filteredFaqs.length} question(s) found
            </span>
          </div>

          <Card className="divide-y dark:divide-gray-800 rounded-2xl overflow-hidden shadow-sm">
            {filteredFaqs.length === 0 ? (
              <div className="p-12 text-center">
                <p className="text-muted-foreground text-base">
                  No matching help articles found for "{searchQuery || selectedSubcategory || selectedCategory}".
                </p>
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCategory(null);
                    setSelectedSubcategory(null);
                  }}
                  className="mt-4"
                >
                  View All FAQs
                </Button>
              </div>
            ) : (
              filteredFaqs.map((faq, index) => (
                <div key={index} className="p-6 transition-colors hover:bg-muted/30">
                  <button
                    onClick={() => setExpandedFaq(expandedFaq === index ? null : index)}
                    className="w-full flex items-center justify-between text-left"
                  >
                    <div className="flex-1 pr-4">
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        {faq.category && (
                          <span className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800 px-2 py-0.5 rounded">
                            {faq.category}
                          </span>
                        )}
                        {faq.subcategory && (
                          <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded">
                            {faq.subcategory}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base sm:text-lg font-semibold text-foreground">
                        {faq.question}
                      </h3>
                    </div>
                    {expandedFaq === index ? (
                      <ChevronUp className="size-5 text-[var(--primary-color)] flex-shrink-0" />
                    ) : (
                      <ChevronDown className="size-5 text-muted-foreground flex-shrink-0" />
                    )}
                  </button>
                  {expandedFaq === index && (
                    <p className="mt-4 text-muted-foreground leading-relaxed text-sm sm:text-base bg-muted/40 p-4 rounded-xl">
                      {faq.answer}
                    </p>
                  )}
                </div>
              ))
            )}
          </Card>
        </div>

        {/* Contact Options */}
        <div>
          <h2 className="text-2xl font-bold text-foreground mb-6">
            Still need help?
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {contactOptions.map((option, index) => {
              const Icon = option.icon;
              return (
                <Card key={index} className="p-6 text-center rounded-2xl shadow-sm hover:shadow-lg transition-all duration-300">
                  <div className="mb-4 flex justify-center">
                    <div className="size-16 rounded-2xl bg-muted flex items-center justify-center relative">
                      <Icon className={`size-8 ${option.color}`} />
                      {option.action === "Start Chat" && unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 size-4 bg-orange-500 rounded-full animate-ping" />
                      )}
                    </div>
                  </div>
                  <h3 className="text-lg font-bold text-foreground mb-2 flex items-center justify-center gap-1.5">
                    <span>{option.title}</span>
                    {option.action === "Start Chat" && unreadCount > 0 && (
                      <span className="px-1.5 py-0.2 text-[10px] font-bold bg-orange-500 text-white rounded-full">
                        {unreadCount}
                      </span>
                    )}
                  </h3>
                  <p className="text-muted-foreground mb-2 text-sm">
                    {option.description}
                  </p>
                  <div className="flex items-center justify-center gap-2 mb-5">
                    <Clock className="size-4 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">
                      {option.availability}
                    </span>
                  </div>
                  <Button
                    onClick={() => handleContactAction(option.action)}
                    className="w-full bg-[var(--primary-color)] hover:bg-orange-600 text-white font-semibold rounded-xl"
                  >
                    {option.action}
                  </Button>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Video Tutorials Card */}
        <Card className="mt-12 p-8 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 border border-orange-200 dark:border-slate-700 rounded-3xl shadow-sm">
          <div className="text-center max-w-2xl mx-auto">
            <Badge className="mb-4 bg-[var(--primary-color)] hover:bg-[var(--primary-color)] text-white">
              Guided Help
            </Badge>
            <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mb-3">
              Step-by-Step Shopping Guides
            </h3>
            <p className="text-slate-600 dark:text-slate-300 mb-6 text-sm sm:text-base">
              Learn how to track orders, apply coupon codes, request hassle-free returns,
              and manage your profile address with ease.
            </p>
            <Button
              onClick={() => setTutorialsModalOpen(true)}
              variant="outline"
              className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white border-orange-300 dark:border-slate-600 hover:bg-orange-100 dark:hover:bg-slate-700 font-semibold px-6 h-11 rounded-xl"
            >
              View guides
            </Button>
          </div>
        </Card>
      </div>

      {/* Modern Live Chat & Support Ticket System Modal */}
      {chatModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setChatModalOpen(false)}
        >
          <div
            className="bg-card rounded-3xl max-w-2xl w-full h-[620px] max-h-[92vh] shadow-2xl border border-border flex flex-col overflow-hidden animate-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:px-6 sm:py-4 border-b border-border bg-muted/30 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {chatView === "chat" && userTickets.length > 1 && (
                  <button
                    onClick={() => setChatView("history")}
                    title="View all ticket conversations"
                    className="p-1.5 hover:bg-muted rounded-xl text-muted-foreground hover:text-foreground transition-colors mr-1"
                  >
                    <ArrowLeft className="size-5" />
                  </button>
                )}
                <div className="relative">
                  <div className="size-10 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-sm">
                    <MessageCircle className="size-5" />
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 size-3 bg-emerald-500 rounded-full border-2 border-card" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-foreground leading-tight">
                      {chatView === "new"
                        ? "New Support Inquiry"
                        : chatView === "history"
                          ? "Support Conversations"
                          : activeTicket?.subject || "Live Support Chat"}
                    </h3>
                    {chatView === "chat" && activeTicket && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${activeTicket.status === "open"
                            ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                            : activeTicket.status === "resolved"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                              : activeTicket.status === "closed"
                                ? "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                                : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                          }`}
                      >
                        {activeTicket.status || "open"}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                    <span className="inline-block size-2 rounded-full bg-emerald-500" />
                    Support Team Online • Ready to help
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {user && chatView !== "new" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setTicketSubject("");
                      setTicketMessage("");
                      setChatView("new");
                    }}
                    className="h-8 text-xs font-semibold rounded-xl gap-1.5 border-dashed"
                  >
                    <PlusCircle className="size-3.5" />
                    <span>New Query</span>
                  </Button>
                )}
                {user && userTickets.length > 1 && chatView !== "history" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setChatView("history")}
                    className="h-8 text-xs font-semibold rounded-xl gap-1 text-muted-foreground hover:text-foreground"
                  >
                    <MessageSquare className="size-3.5" />
                    <span>History ({userTickets.length})</span>
                  </Button>
                )}
                <button
                  onClick={() => setChatModalOpen(false)}
                  className="size-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted text-sm font-semibold transition-colors"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Modal Body */}
            {!user ? (
              /* Non-logged in State */
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-card">
                <div className="size-16 rounded-3xl bg-orange-100 dark:bg-orange-950/40 text-[var(--primary-color)] flex items-center justify-center mb-4 shadow-sm">
                  <UserIcon className="size-8" />
                </div>
                <h4 className="text-xl font-bold text-foreground mb-2">
                  Sign in to Access Support Chat
                </h4>
                <p className="text-sm text-muted-foreground max-w-md mb-6 leading-relaxed">
                  Log in to your account to communicate with our customer support agents, send and receive messages, and view your complete ticket history.
                </p>
                <div className="flex gap-3 w-full max-w-xs">
                  <Button
                    variant="outline"
                    onClick={() => setChatModalOpen(false)}
                    className="flex-1 rounded-xl"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={() => router.push("/login")}
                    className="flex-1 bg-[var(--primary-color)] hover:bg-orange-600 text-white font-semibold rounded-xl"
                  >
                    Log In
                  </Button>
                </div>
              </div>
            ) : chatView === "new" || (!activeTicket && userTickets.length === 0) ? (
              /* New Ticket View */
              <form onSubmit={handleCreateNewTicket} className="flex-1 p-6 flex flex-col overflow-y-auto">
                <div className="mb-4">
                  <p className="text-sm text-muted-foreground">
                    Have a question about an order, delivery, return, or website issue? Send us a message and a live support agent will respond in this chat thread.
                  </p>
                  {/* Quick preset chips */}
                  <div className="flex flex-wrap gap-2 mt-3">
                    {[
                      "Website Technical Issue / Bug Report",
                      "Order Delivery / Tracking Inquiry",
                      "Return & Refund Assistance",
                      "Payment / Coupon Question",
                    ].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setTicketSubject(tag)}
                        className={`text-xs px-2.5 py-1 rounded-lg border transition-colors ${ticketSubject === tag
                            ? "bg-[var(--primary-color)]/10 border-[var(--primary-color)] text-[var(--primary-color)] font-semibold"
                            : "bg-muted/50 border-border hover:bg-muted text-muted-foreground"
                          }`}
                      >
                        + {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-4 flex-1">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground block mb-1.5">
                      Subject / Topic *
                    </label>
                    <Input
                      value={ticketSubject}
                      onChange={(e) => setTicketSubject(e.target.value)}
                      placeholder="e.g. Website Bug, Order #1234 Delay, Payment Issue"
                      required
                      className="rounded-xl h-11"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-muted-foreground block mb-1.5">
                      Your Message / Details *
                    </label>
                    <textarea
                      value={ticketMessage}
                      onChange={(e) => setTicketMessage(e.target.value)}
                      placeholder="Describe what happened or ask your question in detail..."
                      rows={5}
                      required
                      className="w-full p-3.5 text-sm rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] resize-none"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-border mt-4">
                  {userTickets.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setChatView("chat")}
                      className="rounded-xl"
                    >
                      Back to Chat
                    </Button>
                  )}
                  <Button
                    type="submit"
                    disabled={sendingTicket}
                    className="flex-1 bg-[var(--primary-color)] hover:bg-orange-600 text-white rounded-xl font-semibold gap-2"
                  >
                    <Send className="size-4" />
                    <span>{sendingTicket ? "Starting Chat..." : "Start Conversation"}</span>
                  </Button>
                </div>
              </form>
            ) : chatView === "history" ? (
              /* All Tickets List / History */
              <div className="flex-1 p-4 sm:p-6 overflow-y-auto flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="font-bold text-foreground text-sm">Past Conversations ({userTickets.length})</h4>
                  <Button
                    size="sm"
                    onClick={() => {
                      setTicketSubject("");
                      setTicketMessage("");
                      setChatView("new");
                    }}
                    className="bg-[var(--primary-color)] hover:bg-orange-600 text-white rounded-xl text-xs gap-1"
                  >
                    <PlusCircle className="size-3.5" />
                    <span>New Ticket</span>
                  </Button>
                </div>

                <div className="space-y-2.5 flex-1 overflow-y-auto">
                  {userTickets.map((t) => {
                    const lastMsg = t.messages?.[t.messages.length - 1] || { message: t.message, createdAt: t.createdAt };
                    const isSelected = t._id === activeTicketId;
                    return (
                      <div
                        key={t._id}
                        onClick={() => {
                          setActiveTicketId(t._id);
                          setChatView("chat");
                        }}
                        className={`p-4 rounded-2xl border transition-all cursor-pointer ${isSelected
                            ? "border-[var(--primary-color)] bg-[var(--primary-color)]/5 shadow-xs"
                            : "border-border hover:border-[var(--primary-color)]/40 hover:bg-muted/40"
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <h5 className="font-semibold text-sm text-foreground truncate">{t.subject}</h5>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0 ${t.status === "open"
                                ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                                : t.status === "resolved"
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                  : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                              }`}
                          >
                            {t.status || "open"}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground truncate mb-2">
                          {lastMsg.senderRole === "admin" ? "Admin: " : "You: "}
                          {lastMsg.message}
                        </p>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>{new Date(t.lastMessageAt || t.createdAt).toLocaleDateString()}</span>
                          {t.unreadCountUser > 0 && (
                            <span className="px-2 py-0.5 bg-orange-500 text-white text-[10px] font-bold rounded-full animate-pulse">
                              {t.unreadCountUser} new message{t.unreadCountUser > 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Active Chat Conversation View */
              <div className="flex-1 flex flex-col h-full overflow-hidden">
                {/* Messages Stream */}
                <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-4 bg-muted/15">
                  {(!activeTicket?.messages || activeTicket.messages.length === 0) ? (
                    <div className="p-8 text-center text-muted-foreground text-sm">
                      No messages yet in this conversation.
                    </div>
                  ) : (
                    activeTicket.messages.map((msg: any, idx: number) => {
                      const isAdmin = msg.senderRole === "admin" || msg.senderRole === "Admin";
                      return (
                        <div
                          key={msg._id || idx}
                          className={`flex items-start gap-2.5 ${isAdmin ? "justify-start" : "justify-end"
                            }`}
                        >
                          {isAdmin && (
                            <div className="size-8 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                              <ShieldCheck className="size-4" />
                            </div>
                          )}

                          <div
                            className={`max-w-[80%] sm:max-w-[70%] rounded-2xl p-3.5 shadow-xs ${isAdmin
                                ? "bg-card border border-border text-foreground rounded-tl-sm"
                                : "bg-[var(--primary-color)] text-white rounded-tr-sm"
                              }`}
                          >
                            <div className="flex items-center justify-between gap-3 mb-1 text-[11px]">
                              <span
                                className={`font-semibold ${isAdmin ? "text-[var(--primary-color)]" : "text-white/90"
                                  }`}
                              >
                                {isAdmin ? msg.senderName || "Support Team" : "You"}
                              </span>
                              <span
                                className={`text-[10px] ${isAdmin ? "text-muted-foreground" : "text-white/70"
                                  }`}
                              >
                                {new Date(msg.createdAt || Date.now()).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>
                            {msg.message && (
                              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                                {msg.message}
                              </p>
                            )}
                            {msg.image && (
                              <div className="mt-2">
                                <a href={msg.image} target="_blank" rel="noopener noreferrer" className="inline-block group">
                                  <img
                                    src={msg.image}
                                    alt="Attachment"
                                    className="max-w-[200px] sm:max-w-[260px] max-h-[220px] object-cover rounded-xl border border-black/10 dark:border-white/10 shadow-sm group-hover:opacity-90 transition"
                                  />
                                  <span className={`text-[10px] block mt-1 font-medium ${isAdmin ? "text-orange-600 dark:text-orange-400" : "text-white/80"} group-hover:underline`}>
                                    View full image
                                  </span>
                                </a>
                              </div>
                            )}
                          </div>

                          {!isAdmin && (
                            <div className="size-8 rounded-full bg-slate-200 dark:bg-slate-700 text-foreground flex items-center justify-center shrink-0 font-bold text-xs">
                              {(user?.name || "U").slice(0, 1).toUpperCase()}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Attached Image Preview */}
                {attachedImage && (
                  <div className="px-4 py-2.5 bg-muted/50 border-t border-border flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <img
                        src={attachedImage}
                        alt="Upload preview"
                        className="size-12 object-cover rounded-xl border border-border shadow-xs"
                      />
                      <div>
                        <span className="text-xs font-semibold text-foreground block">Image attached</span>
                        <span className="text-[10px] text-muted-foreground">Ready to send with your message</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachedImage("")}
                      className="size-7 rounded-full bg-muted hover:bg-destructive/10 text-muted-foreground hover:text-destructive flex items-center justify-center text-xs transition-colors cursor-pointer"
                      title="Remove attachment"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* Chat Input Bar */}
                <form
                  onSubmit={handleSendReply}
                  className="p-3 sm:p-4 border-t border-border bg-card flex items-center gap-2"
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleClientImageUpload}
                    accept={ALLOWED_USER_IMAGE_ACCEPT}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingImage || sendingReply}
                    className="h-12 w-12 rounded-2xl shrink-0 border-border hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                    title={`Attach image (Max ${MAX_USER_IMAGE_SIZE_MB}MB · JPG, PNG, WebP)`}
                  >
                    <Paperclip className="size-5" />
                  </Button>
                  <Input
                    value={replyInput}
                    onChange={(e) => setReplyInput(e.target.value)}
                    placeholder="Type your message to support..."
                    className="flex-1 rounded-2xl h-12 bg-background border-border text-sm px-4 focus-visible:ring-[var(--primary-color)]"
                    disabled={sendingReply}
                  />
                  <Button
                    type="submit"
                    disabled={(!replyInput.trim() && !attachedImage) || sendingReply || uploadingImage}
                    className="h-12 px-5 bg-[var(--primary-color)] hover:bg-orange-600 text-white rounded-2xl font-semibold gap-2 shrink-0 transition-all shadow-sm cursor-pointer"
                  >
                    <Send className="size-4" />
                    <span className="hidden sm:inline">{sendingReply ? "Sending..." : "Send"}</span>
                  </Button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Video Guides Modal */}
      {tutorialsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setTutorialsModalOpen(false)}
        >
          <div
            className="bg-card rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-foreground">Interactive Guides & Tutorials</h3>
              <button
                onClick={() => setTutorialsModalOpen(false)}
                className="text-muted-foreground hover:text-foreground text-sm font-semibold p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div className="p-4 bg-muted/60 rounded-2xl border border-border">
                <h4 className="font-bold text-sm text-foreground mb-1">1. How to Track Your Order</h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Log in to your account, click on "My Orders" from the top navigation, and select "Track" or "Details" on any pending or shipped order to see live real-time status.
                </p>
              </div>

              <div className="p-4 bg-muted/60 rounded-2xl border border-border">
                <h4 className="font-bold text-sm text-foreground mb-1">2. How to Request a Return</h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Delivered orders can be returned within 30 days. Open "My Orders", click "Return", select the items and reason, and our courier will schedule pickup within 2-3 business days.
                </p>
              </div>

              <div className="p-4 bg-muted/60 rounded-2xl border border-border">
                <h4 className="font-bold text-sm text-foreground mb-1">3. Applying Promo Coupons</h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  On the Checkout page, enter your coupon code in the "Have a Coupon Code?" box and click Apply. The discount will instantly recalculate your order total.
                </p>
              </div>
            </div>

            <div className="pt-5 mt-2 border-t">
              <Button
                onClick={() => setTutorialsModalOpen(false)}
                className="w-full bg-[var(--primary-color)] hover:bg-orange-600 text-white font-semibold rounded-xl"
              >
                Got It
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
