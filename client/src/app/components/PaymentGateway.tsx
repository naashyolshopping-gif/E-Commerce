import { useEffect, useState, MutableRefObject } from "react";
import Link from "next/link";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { Badge } from "./ui/badge";
import { Checkbox } from "./ui/checkbox";
import {
  CreditCard,
  Banknote,
  Shield,
  Lock,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";

interface PaymentGatewayProps {
  amount: number;
  onPaymentComplete?: (paymentData: any) => void | Promise<void>;
  onBeforePayment?: () => boolean;
  onPaymentMethodChange?: (method: string) => void;
  codEnabled?: boolean;
  codCharge?: number;
  showTitle?: boolean;
  disabled?: boolean;
  termsAccepted?: boolean;
  onTermsChange?: (accepted: boolean) => void;
  hideSubmitOnMobile?: boolean;
  paymentTriggerRef?: MutableRefObject<(() => void) | null>;
  onProcessingChange?: (processing: boolean) => void;
}

export function PaymentGateway({
  amount,
  onPaymentComplete,
  onBeforePayment,
  onPaymentMethodChange,
  codEnabled = true,
  codCharge = 0,
  showTitle = true,
  disabled = false,
  termsAccepted = false,
  onTermsChange,
  hideSubmitOnMobile = false,
  paymentTriggerRef,
  onProcessingChange,
}: PaymentGatewayProps) {
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [isProcessing, setIsProcessing] = useState(false);

  // Payment gateway options
  const paymentMethods = [
    {
      id: "card",
      name: "Card / Online Payment",
      icon: CreditCard,
      description: "Pay securely via Stripe (Credit/Debit Card)",
      badge: "Secure",
      logos: ["💳"],
    },
    ...(codEnabled ? [{
      id: "cod",
      name: "Cash on Delivery",
      icon: Banknote,
      description: codCharge > 0 ? `Pay when you receive (+AED ${codCharge.toFixed(2)} COD fee)` : "Pay when you receive",
      badge: "Available",
      logos: ["💵"],
    }] : []),
  ];

  const handleMethodSelect = (methodId: string) => {
    setPaymentMethod(methodId);
    onPaymentMethodChange?.(methodId);
  };

  useEffect(() => {
    if (!codEnabled && paymentMethod === "cod") {
      handleMethodSelect("card");
    }
  }, [codEnabled, paymentMethod]);

  const validatePaymentMethod = () => {
    return true; // Stripe handles its own validation later
  };

  const processPayment = async () => {
    setIsProcessing(true);
    try {
      if (onBeforePayment && !onBeforePayment()) {
        setIsProcessing(false);
        return;
      }
      
      const paymentData = {
        method: paymentMethod,
        amount,
        timestamp: new Date().toISOString(),
      };

      if (onPaymentComplete) await onPaymentComplete(paymentData);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to process checkout");
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePayment = () => {
    if (disabled) {
      toast.error("Please accept Terms & Conditions to continue");
      return;
    }

    if (onBeforePayment && !onBeforePayment()) return;

    if (!validatePaymentMethod()) return;

    processPayment();
  };

  useEffect(() => {
    if (paymentTriggerRef) {
      paymentTriggerRef.current = handlePayment;
    }
    return () => {
      if (paymentTriggerRef) {
        paymentTriggerRef.current = null;
      }
    };
  });

  useEffect(() => {
    onProcessingChange?.(isProcessing);
  }, [isProcessing, onProcessingChange]);

  return (
    <div className="space-y-4">
      {showTitle && (
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-8 rounded-lg bg-[var(--primary-color)]/12 text-[var(--primary-color)] flex items-center justify-center shrink-0">
              <CreditCard className="size-4" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
              Payment Gateway
            </h2>
          </div>
          <Badge
            variant="outline"
            className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[11px] font-semibold px-2.5 py-0.5 shrink-0"
          >
            <Shield className="size-3 mr-1" />
            Secure
          </Badge>
        </div>
      )}

      {/* Prominent Total Amount Display */}
      <div className="px-4 py-3 bg-[var(--primary-color)]/10 dark:bg-[var(--primary-color)]/12 rounded-xl border border-[var(--primary-color)]/30">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs sm:text-sm font-medium text-muted-foreground">
            Total Payable Amount
          </span>
          <span className="text-lg sm:text-xl font-extrabold text-[var(--primary-color)] tabular-nums">
            AED {amount.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Payment Method Selection */}
      <div className="space-y-2.5">
        <Label className="text-[11px] font-bold uppercase tracking-wider block text-muted-foreground">
          Select Payment Method
        </Label>
        <RadioGroup value={paymentMethod} onValueChange={handleMethodSelect} className="gap-2.5">
          {paymentMethods.map((method) => {
            const Icon = method.icon;
            const isSelected = paymentMethod === method.id;

            return (
              <div
                key={method.id}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleMethodSelect(method.id);
                  }
                }}
                className={`relative flex items-start sm:items-center gap-3 sm:gap-3.5 border rounded-xl p-3.5 sm:p-4 cursor-pointer transition-all duration-150 select-none ${
                  isSelected
                    ? "border-[var(--primary-color)] bg-[var(--primary-color)]/8 dark:bg-[var(--primary-color)]/12 ring-1 ring-[var(--primary-color)]/40 shadow-xs"
                    : "border-border/80 bg-background/40 dark:bg-muted/20 hover:border-[var(--primary-color)]/40 hover:bg-muted/40"
                }`}
                onClick={() => handleMethodSelect(method.id)}
              >
                <RadioGroupItem
                  value={method.id}
                  id={method.id}
                  className="size-4.5 shrink-0 mt-1 sm:mt-0 border-muted-foreground/50 text-[var(--primary-color)]"
                />
                <div
                  className={`size-10 rounded-lg flex items-center justify-center shrink-0 transition-colors duration-150 ${
                    isSelected
                      ? "bg-[var(--primary-color)] text-white shadow-sm shadow-[var(--primary-color)]/25"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  <Icon className="size-5" />
                </div>
                <div className="flex-1 min-w-0 pr-5 sm:pr-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm sm:text-[15px] text-foreground leading-snug">
                      {method.name}
                    </span>
                    <Badge
                      variant="secondary"
                      className={`text-[10px] py-0.5 px-2 font-semibold border ${
                        isSelected
                          ? "bg-[var(--primary-color)]/15 text-[var(--primary-color)] border-[var(--primary-color)]/30"
                          : "bg-muted text-muted-foreground border-border/60"
                      }`}
                    >
                      {method.badge}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed break-words">
                    {method.description}
                  </p>
                </div>
                {isSelected && (
                  <CheckCircle2 className="size-4.5 text-[var(--primary-color)] shrink-0 absolute top-3.5 right-3.5 sm:static" />
                )}
              </div>
            );
          })}
        </RadioGroup>
      </div>

      {/* COD Processing Notice (shown only when Cash on Delivery is selected) */}
      {paymentMethod === "cod" && (
        <div className="px-3.5 py-2.5 bg-amber-500/8 dark:bg-amber-950/25 border border-amber-500/25 rounded-xl">
          <div className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-400">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span className="leading-snug">
              COD orders may take 1–2 additional business days for processing.
            </span>
          </div>
        </div>
      )}

      {/* Security Info Panel */}
      <div className="p-3.5 bg-emerald-500/8 dark:bg-emerald-950/25 border border-emerald-500/25 rounded-xl">
        <div className="flex items-start gap-2.5">
          <Shield className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Secure Payment
            </p>
            <p className="text-[11px] text-emerald-700/85 dark:text-emerald-400/90 leading-relaxed mt-0.5">
              All transactions are encrypted and secure. Your payment information is never stored on our servers.
            </p>
          </div>
        </div>
      </div>

      {/* Terms and Conditions Checkbox */}
      {onTermsChange && (
        <div className="p-3.5 rounded-xl bg-muted/40 dark:bg-muted/25 border border-border/80 flex items-start gap-3 transition-colors duration-150">
          <Checkbox
            id="terms-gateway"
            checked={termsAccepted}
            onCheckedChange={(checked) => onTermsChange(!!checked)}
            className="mt-0.5 shrink-0"
          />
          <Label
            htmlFor="terms-gateway"
            className="block flex-1 text-xs sm:text-[13px] font-normal text-muted-foreground cursor-pointer leading-relaxed"
          >
            I agree to the{" "}
            <Link href="/terms" className="text-[var(--primary-color)] font-semibold hover:underline">
              Terms &amp; Conditions
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-[var(--primary-color)] font-semibold hover:underline">
              Privacy Policy
            </Link>
            .
          </Label>
        </div>
      )}

      {/* Pay / Place Order Button (desktop inline; mobile uses sticky bottom bar when hideSubmitOnMobile is set) */}
      <div className={hideSubmitOnMobile ? "hidden lg:block pt-1" : "pt-1"}>
        <Button
          size="lg"
          onClick={handlePayment}
          className={`w-full bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-[var(--primary-color)] text-white h-12 text-sm sm:text-base font-bold shadow-md hover:shadow-lg transition-all duration-150 border-none rounded-xl cursor-pointer ${
            disabled || isProcessing ? "opacity-55 cursor-not-allowed" : ""
          }`}
        >
          {isProcessing ? (
            <>
              <div className="size-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
              {paymentMethod === "cod" ? "Placing Order..." : "Processing Payment..."}
            </>
          ) : paymentMethod === "cod" ? (
            <>
              <CheckCircle2 className="size-4 mr-2" />
              Place Order · AED {amount.toFixed(2)}
            </>
          ) : (
            <>
              <Lock className="size-4 mr-2" />
              Pay Now · AED {amount.toFixed(2)}
            </>
          )}
        </Button>
      </div>

      {/* Trust Badges */}
      <div className="pt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <Shield className="size-3.5 text-muted-foreground/80" />
          <span>SSL Encrypted</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Lock className="size-3.5 text-muted-foreground/80" />
          <span>PCI DSS Compliant</span>
        </div>
        <div className="flex items-center gap-1.5">
          <CheckCircle2 className="size-3.5 text-muted-foreground/80" />
          <span>Verified Merchant</span>
        </div>
      </div>
    </div>
  );
}


