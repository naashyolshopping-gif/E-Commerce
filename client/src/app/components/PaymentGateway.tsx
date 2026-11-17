import { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { Separator } from "./ui/separator";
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

  const selectedMethod = paymentMethods.find((m) => m.id === paymentMethod);

  return (
    <Card className="p-1 sm:p-2 bg-card border-none shadow-none">
      {showTitle && (
        <>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-foreground">
              Payment Gateway
            </h2>
            <Badge
              variant="outline"
              className="bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800 text-[11px]"
            >
              <Shield className="size-3 mr-1" />
              Secure
            </Badge>
          </div>
          <Separator className="mb-3" />
        </>
      )}

      {/* Amount Display */}
      <div className="mb-3.5 p-2.5 sm:p-3 bg-gradient-to-r from-[var(--primary-color)]/10 to-orange-500/10 dark:from-[var(--primary-color)]/20 dark:to-orange-500/20 rounded-xl border border-[var(--primary-color)]/30">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">
            Total Amount
          </span>
          <span className="text-lg sm:text-xl font-bold text-[var(--primary-color)]">
            AED {amount.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Payment Method Selection - Larger, touch-friendly cards Per Issue 30 */}
      <div className="mb-4">
        <Label className="text-xs font-bold uppercase tracking-wider mb-2.5 block text-foreground">
          Select Payment Method
        </Label>
        <RadioGroup value={paymentMethod} onValueChange={handleMethodSelect}>
          <div className="grid grid-cols-1 gap-2.5">
            {paymentMethods.map((method) => {
              const Icon = method.icon;
              const isSelected = paymentMethod === method.id;

              return (
                <div
                  key={method.id}
                  className={`relative flex items-center gap-3.5 border-2 rounded-2xl p-4 sm:p-4.5 cursor-pointer transition-all duration-200 select-none ${
                    isSelected
                      ? "border-[var(--primary-color)] bg-[var(--primary-color)]/5 dark:bg-[var(--primary-color)]/10 shadow-sm ring-1 ring-[var(--primary-color)]"
                      : "border-border bg-card hover:border-[var(--primary-color)]/40 hover:bg-muted/40"
                  }`}
                  onClick={() => handleMethodSelect(method.id)}
                >
                  <RadioGroupItem value={method.id} id={method.id} className="size-5 shrink-0" />
                  <Label
                    htmlFor={method.id}
                    className="flex-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2.5 rounded-xl flex-shrink-0 transition-colors ${
                          isSelected
                            ? "bg-[var(--primary-color)] text-white shadow-md shadow-[var(--primary-color)]/25"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        <Icon className="size-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm sm:text-base text-foreground">
                            {method.name}
                          </span>
                          {method.logos.map((logo, idx) => (
                            <span key={idx} className="text-base shrink-0">
                              {logo}
                            </span>
                          ))}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                          {method.description}
                        </p>
                      </div>
                      <Badge
                        variant="secondary"
                        className="text-[10px] bg-muted flex-shrink-0 hidden sm:flex py-1 px-2 font-medium"
                      >
                        {method.badge}
                      </Badge>
                    </div>
                  </Label>
                  {isSelected && (
                    <CheckCircle2 className="absolute top-3 right-3 size-4 text-[var(--primary-color)]" />
                  )}
                </div>
              );
            })}
          </div>
        </RadioGroup>
      </div>

      <Separator className="my-3" />

      {/* Payment Details Based on Selected Method */}
      <div className="space-y-3">
        {paymentMethod === "card" && (
          <div className="space-y-2 animate-in fade-in slide-in-from-top-3 duration-300">
            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl">
              <div className="flex items-start gap-3">
                <CreditCard className="size-5 text-blue-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-xs text-foreground mb-1">
                    Pay via Stripe
                  </h3>
                  <p className="text-xs text-muted-foreground mb-1.5">
                    You will be securely redirected to Stripe or a secure modal will appear to complete your card payment.
                  </p>
                  <div className="flex gap-2 text-[11px] text-muted-foreground">
                    <span>💳 Visa</span>
                    <span>💳 Mastercard</span>
                    <span>💳 Amex</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {paymentMethod === "cod" && (
          <div className="space-y-2 animate-in fade-in slide-in-from-top-3 duration-300">
            <div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl">
              <div className="flex items-start gap-3">
                <Banknote className="size-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-xs text-foreground mb-1">
                    Cash on Delivery
                  </h3>
                  <p className="text-xs text-muted-foreground mb-1.5">
                    Pay with cash when your order is delivered to your doorstep.
                  </p>
                  <div className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                    <AlertCircle className="size-3.5 flex-shrink-0 mt-0.5" />
                    <span>
                      COD orders may take 1-2 additional days for processing
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <Separator className="my-3" />

      {/* Security Info */}
      <div className="mb-4 p-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl">
        <div className="flex items-start gap-2.5">
          <Shield className="size-4 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-semibold text-green-900 dark:text-green-300 mb-0.5">
              Secure Payment
            </p>
            <p className="text-[11px] text-green-700 dark:text-green-400 leading-tight">
              All transactions are encrypted and secure. Your payment information is never stored on our servers.
            </p>
          </div>
        </div>
      </div>

      {/* Terms and Conditions Checkbox Directly Above Place Order Button Per Issue 23 */}
      {onTermsChange && (
        <div className="mb-4 p-3.5 rounded-xl bg-muted/60 border border-border flex items-start gap-3">
          <Checkbox
            id="terms-gateway"
            checked={termsAccepted}
            onCheckedChange={(checked) => onTermsChange(!!checked)}
            className="mt-0.5"
          />
          <Label htmlFor="terms-gateway" className="text-xs text-muted-foreground cursor-pointer leading-relaxed">
            I agree to the{" "}
            <Link href="/terms" className="text-[var(--primary-color)] font-semibold hover:underline">
              Terms & Conditions
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-[var(--primary-color)] font-semibold hover:underline">
              Privacy Policy
            </Link>
          </Label>
        </div>
      )}

      {/* Pay / Place Order Button */}
      <Button
        size="lg"
        onClick={handlePayment}
        className={`w-full bg-gradient-to-r from-[var(--primary-color)] to-orange-600 hover:from-orange-600 hover:to-[var(--primary-color)] text-white h-12 text-base font-bold shadow-md hover:shadow-lg transition-all border-none rounded-xl ${disabled || isProcessing ? "opacity-50 cursor-not-allowed" : ""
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
            Place Order (AED {amount.toFixed(2)})
          </>
        ) : (
          <>
            <Lock className="size-4 mr-2" />
            Pay Now (AED {amount.toFixed(2)})
          </>
        )}
      </Button>

      {/* Trust Badges */}
      <div className="mt-3 flex items-center justify-center gap-3 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-1">
          <Shield className="size-3" />
          <span>SSL Encrypted</span>
        </div>
        <div className="flex items-center gap-1">
          <Lock className="size-3" />
          <span>PCI DSS Compliant</span>
        </div>
        <div className="flex items-center gap-1">
          <CheckCircle2 className="size-3" />
          <span>Verified Merchant</span>
        </div>
      </div>
    </Card>
  );
}


