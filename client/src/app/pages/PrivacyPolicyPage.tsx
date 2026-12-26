"use client";

import { useEffect, useState } from "react";
import { Shield, Lock, Database, Mail } from "lucide-react";
import { Card } from "../components/ui/card";
import { cmsApi } from "../../services/api";
import { CmsRichContent } from "../components/CmsRichContent";

interface CmsPageData {
  title?: string;
  metaDescription?: string;
  content?: string;
  status?: string;
  updatedAt?: string;
}

export function PrivacyPolicyPage() {
  const [cmsPage, setCmsPage] = useState<CmsPageData | null>(null);
  const [cmsLoading, setCmsLoading] = useState(true);

  useEffect(() => {
    cmsApi
      .getPage("privacy-policy")
      .then((data) => {
        if (data && data.status !== "Draft" && data.content?.trim()) {
          setCmsPage(data);
        }
      })
      .catch(() => {})
      .finally(() => setCmsLoading(false));
  }, []);

  const lastUpdated = cmsPage?.updatedAt
    ? new Date(cmsPage.updatedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "April 2026";

  return (
    <div className="min-h-screen bg-muted dark:bg-transparent">
      {/* Header */}
      <div className="bg-background dark:bg-card/40 border-b border-border">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-12">
          <div className="flex items-center gap-3 mb-4">
            <div className="size-12 bg-gradient-to-br from-[var(--primary-color)] to-orange-600 rounded-lg flex items-center justify-center shrink-0">
              <Shield className="size-6 text-white" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground">
              {cmsPage?.title || "Privacy Policy"}
            </h1>
          </div>
          <p className="text-lg text-muted-foreground mb-4">
            {cmsPage?.metaDescription ||
              "At NAASHYOL, we take your privacy seriously. This policy explains how we collect, use, and protect your personal information."}
          </p>
          <p className="text-sm text-muted-foreground">Last updated: {lastUpdated}</p>
        </div>
      </div>

      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-12">
        {cmsLoading ? (
          <div className="space-y-4">
            <div className="h-32 rounded-xl bg-background/60 animate-pulse border border-border" />
            <div className="h-44 rounded-xl bg-background/60 animate-pulse border border-border" />
          </div>
        ) : cmsPage?.content ? (
          <CmsRichContent content={cmsPage.content} />
        ) : (
          <div className="space-y-6">
            <Card className="p-8 bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800">
              <p className="text-muted-foreground leading-relaxed">
                This Privacy Policy describes how NAASHYOL collects, uses, and safeguards your personal information when you visit or make a purchase on our platform.
              </p>
            </Card>
            <Card className="p-8">
              <div className="flex items-start gap-4">
                <Mail className="size-8 text-[var(--primary-color)] flex-shrink-0 mt-1" />
                <div>
                  <h3 className="text-xl font-bold text-foreground mb-3">Contact Us About Privacy</h3>
                  <p className="text-muted-foreground mb-2">
                    For any privacy questions or data requests, email us at{" "}
                    <strong className="text-foreground">support@naashyol.com</strong>.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Trust Badges */}
        <div className="mt-12 text-center">
          <p className="text-sm text-muted-foreground mb-4">
            We are committed to protecting your privacy and security
          </p>
          <div className="flex items-center justify-center gap-6 flex-wrap">
            <div className="flex items-center gap-2">
              <Shield className="size-5 text-green-600 dark:text-green-400" />
              <span className="text-sm font-medium text-muted-foreground">SSL Secured</span>
            </div>
            <div className="flex items-center gap-2">
              <Lock className="size-5 text-blue-600 dark:text-blue-400" />
              <span className="text-sm font-medium text-muted-foreground">PCI Compliant</span>
            </div>
            <div className="flex items-center gap-2">
              <Database className="size-5 text-purple-600 dark:text-purple-400" />
              <span className="text-sm font-medium text-muted-foreground">Data Protected</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
