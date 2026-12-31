# change4.ps1 - Support page rebuilt with Ant Design + design tokens. Frontend only.
# Needs change3.ps1 first. Run from the Code2 folder:  .\change4.ps1
$ErrorActionPreference = "Stop"
function Stop-Patch($msg) { Write-Host "STOP: $msg (nothing was changed)." -ForegroundColor Red; exit 1 }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$pageRel = "frontend\src\pages\support\SupportPage.tsx"
$tokenRel = "frontend\src\theme\supportTokens.ts"
$page = Join-Path $root $pageRel
$token = Join-Path $root $tokenRel

if (-not (Test-Path -LiteralPath $page)) { Stop-Patch "SupportPage.tsx not found. Run this from the Code2 folder" }
$old = [System.IO.File]::ReadAllText($page)
if ($old.Contains("theme/supportTokens")) { Write-Host "Already applied, nothing to do." -ForegroundColor Yellow; exit 0 }
if (-not $old.Contains("MAX_FILE_MB")) { Stop-Patch "change3.ps1 is not applied yet. Run .\change3.ps1 first" }

# ---------- Step 1: design tokens ----------
$tokenCode = @'
/**
 * Design tokens for the Support page. Change a value here and the whole page follows.
 * Sizes are the spec's screenshot measurements scaled up by about 1.2 so text stays readable.
 */
import type { ThemeConfig } from "antd";

export const supportColors = {
  primary: "#A8101B",
  primaryHover: "#8F0E18",
  primaryActive: "#780B14",
  heading: "#202633",
  text: "#303640",
  secondary: "#737B87",
  placeholder: "#858B95",
  icon: "#586273",
  background: "#FFFFFF",
  footer: "#F9FAFB",
  border: "#E9EBEF",
  divider: "#EEEEEE",
  iconBg: "#FFF0EF",
  optionActive: "#FFF0F1",
} as const;

export const supportSize = {
  font: 11,
  fontSmall: 10,
  control: 30,
  option: 28,
  radius: 7,
  labelColumn: 240,
  labelColumnTablet: 180,
  textarea: 170,
  rowGap: 16,
} as const;

/** CSS variables so Tailwind classes read the same tokens as Ant Design. */
export const supportCssVars = {
  "--sp-primary": supportColors.primary,
  "--sp-heading": supportColors.heading,
  "--sp-text": supportColors.text,
  "--sp-secondary": supportColors.secondary,
  "--sp-icon": supportColors.icon,
  "--sp-bg": supportColors.background,
  "--sp-footer": supportColors.footer,
  "--sp-border": supportColors.border,
  "--sp-divider": supportColors.divider,
  "--sp-icon-bg": supportColors.iconBg,
} as Record<string, string>;

export const supportTheme: ThemeConfig = {
  token: {
    colorPrimary: supportColors.primary,
    colorError: supportColors.primary,
    colorText: supportColors.text,
    colorTextHeading: supportColors.heading,
    colorTextSecondary: supportColors.secondary,
    colorTextPlaceholder: supportColors.placeholder,
    colorBorder: supportColors.border,
    colorSplit: supportColors.divider,
    colorBgContainer: supportColors.background,
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: supportSize.font,
    fontSizeSM: supportSize.fontSmall,
    fontSizeLG: supportSize.font,
    controlHeight: supportSize.control,
    borderRadius: supportSize.radius,
    borderRadiusLG: supportSize.radius,
    borderRadiusSM: supportSize.radius,
    boxShadowSecondary: "0 3px 8px rgba(15,23,42,0.08), 0 1px 2px rgba(15,23,42,0.04)",
  },
  components: {
    Select: {
      borderRadiusSM: 0, // square highlight row, as in the spec
      optionActiveBg: supportColors.optionActive,
      optionSelectedBg: supportColors.optionActive,
      optionSelectedFontWeight: 400,
      optionHeight: supportSize.option,
      optionFontSize: supportSize.font,
      optionPadding: "5px 8px",
    },
    Button: {
      colorPrimaryHover: supportColors.primaryHover,
      colorPrimaryActive: supportColors.primaryActive,
      fontWeight: 600,
      primaryShadow: "none",
      defaultShadow: "none",
    },
    Form: {
      itemMarginBottom: supportSize.rowGap,
      labelColor: supportColors.text,
      labelFontSize: supportSize.font,
    },
  },
};
'@

# ---------- Step 2: Support page with Ant Design ----------
$pageCode = @'
import React, { useEffect, useState } from "react";
import { Alert, Button, ConfigProvider, Empty, Form, Input, Segmented, Select, Spin, Tag, Upload } from "antd";
import { AtSign, Mail, MailCheck, Paperclip, Send, X } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { supportApiService } from "../../api/supportApiService";
import type { SupportTicketSummary } from "../../api/supportApiService";
import { supportCssVars, supportSize, supportTheme } from "../../theme/supportTokens";

const SUPPORT_CATEGORIES = [
  "Technical / System Issue",
  "Production & Machinery Query",
  "Sales & Quotation Support",
  "Billing & Accounting",
  "General Inquiry / Feature Request",
  "Other",
].map((name) => ({ label: name, value: name }));

const MAX_FILE_MB = 10;
const FILE_TYPES = [".png", ".jpg", ".jpeg", ".pdf", ".log", ".txt", ".csv"];

type SupportForm = { email: string; category?: string; subject?: string; message: string };
type View = "new" | "history";

export const SupportPage: React.FC = () => {
  const { user } = useCurrentUser();
  const [form] = Form.useForm<SupportForm>();
  const email = Form.useWatch("email", form);
  const message = Form.useWatch("message", form) ?? "";

  const [view, setView] = useState<View>("new");
  const [history, setHistory] = useState<SupportTicketSummary[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (user?.email && !form.getFieldValue("email")) {
      form.setFieldValue("email", user.email);
    }
  }, [user?.email, view, form]);

  useEffect(() => {
    if (view !== "history" || !user?.email) return;
    setLoadingHistory(true);
    void supportApiService.getConversations(user.email).then((res) => {
      if (res.ok) setHistory(res.conversations);
      setLoadingHistory(false);
    });
  }, [view, user?.email]);

  const pickFile = (selected: File) => {
    const extension = selected.name.slice(selected.name.lastIndexOf(".")).toLowerCase();
    if (!FILE_TYPES.includes(extension)) toast.error("Attach a PNG, JPG, PDF or machine log file.");
    else if (selected.size > MAX_FILE_MB * 1024 * 1024) toast.error(`Attachment must be under ${MAX_FILE_MB} MB.`);
    else setFile(selected);
    return Upload.LIST_IGNORE; // file is sent with the form, not uploaded on its own
  };

  const send = async (values: SupportForm) => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg("");
    setSentTo("");
    const targetEmail = values.email.trim();
    const res = await supportApiService.sendMessage(
      values.message.trim(),
      file,
      {
        name: user?.fullName || "MRP User",
        email: targetEmail,
        role: user?.role || "",
        department: (user as any)?.department || "",
      },
      null,
      targetEmail,
      {
        category: values.category || "General Inquiry",
        subject: (values.subject || "").trim(),
        origin: "form",
        responseChannel: "email",
      }
    );
    setSubmitting(false);

    if (res.ok) {
      form.resetFields(["category", "subject", "message"]);
      setFile(null);
      setSentTo(targetEmail);
      toast.success(`Message sent. Replies go to ${targetEmail}`);
    } else {
      setErrorMsg(res.message || "Message was not sent. Please try again.");
    }
  };

  return (
    <DashboardLayout hideHeader>
      <ConfigProvider theme={supportTheme}>
        <div className="flex min-h-screen w-full flex-col bg-[var(--sp-bg)]" style={supportCssVars}>
          <header className="flex h-[47px] shrink-0 items-center justify-between border-b border-[var(--sp-divider)] px-4">
            <h1 className="text-[17px] font-bold leading-[22px] tracking-[-0.3px] text-[var(--sp-heading)]">Support</h1>
            <NotificationBellButton />
          </header>

          <div className="flex min-h-[56px] shrink-0 flex-wrap items-center gap-2.5 border-b border-[var(--sp-divider)] px-4 py-2">
            <div className="flex h-[31px] w-[31px] items-center justify-center rounded-[7px] bg-[var(--sp-icon-bg)]">
              <Mail className="h-3.5 w-3.5 text-[var(--sp-primary)]" strokeWidth={1.8} />
            </div>
            <div>
              <h2 className="text-[13px] font-bold leading-[17px] text-[var(--sp-heading)]">
                {view === "new" ? "Send a Message" : "Your Tickets"}
              </h2>
              <p className="text-[11px] leading-[14px] text-[var(--sp-secondary)]">
                {view === "new" ? "Describe your issue or query in detail." : "Your past and active support queries."}
              </p>
            </div>
            <Segmented<View>
              className="!ml-auto"
              value={view}
              onChange={setView}
              options={[
                { label: "New Query", value: "new" },
                { label: "Ticket History", value: "history" },
              ]}
            />
          </div>

          <TagGatedSection entityType="support" sectionKey="support_tickets" className="w-full">
            {view === "new" ? (
              <Form<SupportForm>
                form={form}
                onFinish={send}
                layout="horizontal"
                colon={false}
                labelAlign="left"
                labelWrap
                labelCol={{ xs: { span: 24 }, md: { flex: `${supportSize.labelColumnTablet}px` }, lg: { flex: `${supportSize.labelColumn}px` } }}
                wrapperCol={{ xs: { span: 24 }, md: { flex: "1 1 0" } }}
                requiredMark={(label, { required }) => (
                  <>
                    {label}
                    {required && <span className="ml-1 font-bold text-[var(--sp-primary)]">*</span>}
                  </>
                )}
                className="flex min-h-[calc(100vh-103px)] flex-col [&_.ant-form-item-label>label]:!font-semibold"
              >
                <div className="px-4 py-4">
                  {sentTo && (
                    <Alert
                      className="!mb-4"
                      type="success"
                      showIcon
                      closable={{ onClose: () => setSentTo("") }}
                      title={`Your message was sent. The support team will reply to ${sentTo}.`}
                    />
                  )}
                  {errorMsg && <Alert className="!mb-4" type="error" showIcon title={errorMsg} />}

                  <Form.Item
                    name="email"
                    label="Email Address"
                    rules={[
                      { required: true, message: "Enter your email address." },
                      { type: "email", message: "Enter a valid email address." },
                    ]}
                  >
                    <Input prefix={<AtSign className="h-3 w-3 text-[var(--sp-icon)]" />} autoComplete="email" />
                  </Form.Item>

                  <Form.Item name="category" label="Category">
                    <Select placeholder="Select category" options={SUPPORT_CATEGORIES} />
                  </Form.Item>

                  <Form.Item name="subject" label="Subject">
                    <Input placeholder="Enter a short subject here" />
                  </Form.Item>

                  <Form.Item label="Message" htmlFor="message">
                    <div className="relative">
                      <Form.Item
                        name="message"
                        noStyle
                        rules={[{ required: true, whitespace: true, message: "Type your message before sending." }]}
                      >
                        <Input.TextArea
                          id="message"
                          maxLength={1000}
                          placeholder="Type your message here.."
                          style={{ height: supportSize.textarea, paddingBottom: 22 }}
                        />
                      </Form.Item>
                      <span className="pointer-events-none absolute bottom-1.5 right-2.5 text-[10px] font-medium tabular-nums text-[var(--sp-primary)]">
                        {message.length}/1000
                      </span>
                    </div>
                  </Form.Item>

                  <Form.Item label="Attachment">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Upload accept={FILE_TYPES.join(",")} showUploadList={false} beforeUpload={pickFile}>
                        <Button icon={<Paperclip className="h-3 w-3" />}>Attach File (optional)</Button>
                      </Upload>
                      {file ? (
                        <Tag closable={{ closeIcon: <X className="h-3 w-3" />, "aria-label": "Remove file" }} onClose={() => setFile(null)} key={file.name}>
                          {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
                        </Tag>
                      ) : (
                        <span className="text-[var(--sp-secondary)]">PNG, JPG, PDF, or machine log up to {MAX_FILE_MB} MB</span>
                      )}
                    </div>
                  </Form.Item>
                </div>

                {/* Right padding keeps the button clear of the floating AI and chat icons */}
                <div className="sticky bottom-0 mt-auto flex min-h-[49px] flex-wrap items-center justify-between gap-2.5 border-t border-[var(--sp-border)] bg-[var(--sp-footer)] py-2 pl-4 pr-24">
                  <p className="flex items-center gap-1.5 text-[11px] text-[var(--sp-icon)]">
                    <MailCheck className="h-3 w-3 shrink-0" />
                    <span>
                      Direct replies are sent to <strong className="font-semibold text-[var(--sp-text)]">{email || "your email"}</strong>.
                    </span>
                  </p>
                  <Button type="primary" htmlType="submit" loading={submitting} icon={<Send className="h-3 w-3" />}>
                    {submitting ? "Sending..." : "Send Message"}
                  </Button>
                </div>
              </Form>
            ) : (
              <div className="px-4 py-4">
                <Spin spinning={loadingHistory}>
                  {history.length === 0 ? (
                    <Empty description="No support tickets found.">
                      <Button onClick={() => setView("new")}>Create your first query</Button>
                    </Empty>
                  ) : (
                    <div className="space-y-2.5">
                      {history.map((ticket) => (
                        <div key={ticket.id} className="rounded-lg border border-[var(--sp-border)] p-3">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="min-w-0 flex-1 truncate text-[12px] font-bold text-[var(--sp-heading)]">
                              {ticket.title || `Ticket #${ticket.id}`}
                            </h3>
                            <Tag color="red">{ticket.status}</Tag>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] text-[var(--sp-icon)]">{ticket.snippet}</p>
                          <p className="mt-2 text-[10px] text-[var(--sp-secondary)]">
                            Last updated {new Date(ticket.updatedAt).toLocaleDateString()}, ticket #{ticket.id}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </Spin>
              </div>
            )}
          </TagGatedSection>
        </div>
      </ConfigProvider>
    </DashboardLayout>
  );
};

export default SupportPage;
'@

New-Item -ItemType Directory -Force -Path (Split-Path $token -Parent) | Out-Null
foreach ($pair in @(@($token, $tokenCode, $tokenRel), @($page, $pageCode, $pageRel))) {
    $text = $pair[1].Replace("`r`n", "`n") + "`n"
    if ($old.Contains("`r`n")) { $text = $text.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText($pair[0], $text, $utf8)
    Write-Host "  OK  $($pair[2])" -ForegroundColor Gray
}
Write-Host "DONE. Open Support & Help and press Ctrl+F5." -ForegroundColor Green