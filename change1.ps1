# change3.ps1 - Item list ka delete popup: browser confirm() ki jagah themed AlertDialog. Sirf frontend.
# Chalayein (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change3.ps1
# Wapas lene ke liye:           powershell -ExecutionPolicy Bypass -File .\change3.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { Write-Host 'ERROR: Ye script Code2 folder se chalayein.' -ForegroundColor Red; exit 1 }

$backup  = Join-Path $root '.change3-backup'
$menu    = 'frontend\src\components\items\ItemRowMenuV2.tsx'
$cssFile = 'frontend\src\index.css'
$newFiles = @(
  'frontend\src\components\ui\shadcn-button.tsx',
  'frontend\src\components\ui\alert-dialog.tsx',
  'frontend\src\components\items\DeleteItemDialog.tsx'
)
$editFiles = @($menu, $cssFile, 'frontend\package.json', 'package-lock.json')

function Full($rel) { Join-Path $root $rel }
function Fail($msg) { Write-Host "ERROR: $msg" -ForegroundColor Red; exit 1 }
function ReadLf($rel) { [IO.File]::ReadAllText((Full $rel)).Replace("`r`n", "`n") }
function WriteText($rel, $text, $crlf) {
  $text = $text.Replace("`r`n", "`n")
  if ($crlf) { $text = $text.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText((Full $rel), $text, $utf8)
}
function IsCrlf($rel) { [IO.File]::ReadAllText((Full $rel)).Contains("`r`n") }
function Swap($text, $old, $new, $label) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  $first = $text.IndexOf($old, [StringComparison]::Ordinal)
  if ($first -lt 0 -or $text.IndexOf($old, $first + 1, [StringComparison]::Ordinal) -ge 0) {
    Fail "ItemRowMenuV2.tsx mein '$label' wala hissa match nahi hua. Koi file change nahi hui."
  }
  return $text.Replace($old, $new)
}

if ($Undo) {
  if (-not (Test-Path $backup)) { Fail 'Backup nahi mila, undo nahi ho sakta.' }
  foreach ($f in $editFiles) {
    $b = Join-Path $backup ($f -replace '[\\/]', '__')
    if (Test-Path $b) { Copy-Item $b (Full $f) -Force }
  }
  foreach ($f in $newFiles) { if (Test-Path (Full $f)) { Remove-Item (Full $f) -Force } }
  Push-Location $root
  npm install --ignore-scripts
  Pop-Location
  Remove-Item $backup -Recurse -Force
  Write-Host 'change3 wapas le li gayi.' -ForegroundColor Green
  exit 0
}

$buttonCode = @'
import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline:
          "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3",
        lg: "h-11 rounded-md px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  },
)
Button.displayName = "Button"

export { Button, buttonVariants }

'@

$alertCode = @'
"use client"

import * as React from "react"
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/shadcn-button"

const AlertDialog = AlertDialogPrimitive.Root
const AlertDialogTrigger = AlertDialogPrimitive.Trigger
const AlertDialogPortal = AlertDialogPrimitive.Portal

const AlertDialogOverlay = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Overlay
    data-app-alert="overlay"
    className={cn("fixed inset-0 z-[100000] bg-black/60", className)}
    {...props}
    ref={ref}
  />
))
AlertDialogOverlay.displayName = AlertDialogPrimitive.Overlay.displayName

const AlertDialogContent = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Content>
>(({ className, ...props }, ref) => (
  <AlertDialogPortal>
    <AlertDialogOverlay />
    <AlertDialogPrimitive.Content
      ref={ref}
      data-app-alert="content"
      className={cn(
        "fixed left-[50%] top-[50%] z-[100000] grid w-[calc(100%-2rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border bg-background p-6 shadow-lg",
        className
      )}
      {...props}
    />
  </AlertDialogPortal>
))
AlertDialogContent.displayName = AlertDialogPrimitive.Content.displayName

const AlertDialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-2 text-center sm:text-left", className)} {...props} />
)
AlertDialogHeader.displayName = "AlertDialogHeader"

const AlertDialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)} {...props} />
)
AlertDialogFooter.displayName = "AlertDialogFooter"

const AlertDialogTitle = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Title ref={ref} className={cn("text-lg font-semibold", className)} {...props} />
))
AlertDialogTitle.displayName = AlertDialogPrimitive.Title.displayName

const AlertDialogDescription = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
))
AlertDialogDescription.displayName = AlertDialogPrimitive.Description.displayName

const AlertDialogAction = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Action>,
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Action>
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Action ref={ref} className={cn(buttonVariants(), className)} {...props} />
))
AlertDialogAction.displayName = AlertDialogPrimitive.Action.displayName

const AlertDialogCancel = React.forwardRef<
  React.ElementRef<typeof AlertDialogPrimitive.Cancel>,
  React.ComponentPropsWithoutRef<typeof AlertDialogPrimitive.Cancel>
>(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Cancel
    ref={ref}
    className={cn(buttonVariants({ variant: "outline" }), "mt-2 sm:mt-0", className)}
    {...props}
  />
))
AlertDialogCancel.displayName = AlertDialogPrimitive.Cancel.displayName

export {
  AlertDialog,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
}

'@

$dialogCode = @'
import React from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { CatalogItem } from "../../types/item.types";

export interface DeleteTarget {
  id: CatalogItem["id"];
  name: string;
  isGroup: boolean;
}

interface Props {
  target: DeleteTarget | null;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  returnFocusRef: React.RefObject<HTMLButtonElement | null>;
}

export const DeleteItemDialog: React.FC<Props> = ({ target, deleting, onCancel, onConfirm, returnFocusRef }) => (
  <AlertDialog
    open={target !== null}
    onOpenChange={(open) => {
      if (!open && !deleting) onCancel();
    }}
  >
    <AlertDialogContent
      className="text-left"
      onCloseAutoFocus={(e) => {
        e.preventDefault();
        returnFocusRef.current?.focus();
      }}
    >
      <AlertDialogHeader>
        <AlertDialogTitle className="break-words text-gray-900">
          Delete &ldquo;{target?.name}&rdquo;?
        </AlertDialogTitle>
        <AlertDialogDescription className="text-gray-500">
          {target?.isGroup
            ? "This also deletes all sizes with no PO/GRN links. This cannot be undone."
            : "This item will be removed from your item list. This cannot be undone."}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel
          disabled={deleting}
          className="border-gray-300 bg-white text-gray-700 hover:bg-gray-50 hover:text-gray-900"
        >
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction
          disabled={deleting}
          className="bg-[#A00000] font-semibold text-white hover:bg-[#800000]"
          onClick={(e) => {
            // Request poori hone tak dialog khula rahe
            e.preventDefault();
            onConfirm();
          }}
        >
          {deleting ? "Deleting..." : "Delete item"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

'@

$oldImport = @'
import type { CatalogItem } from "../../types/item.types";

'@

$newImport = @'
import type { CatalogItem } from "../../types/item.types";
import { DeleteItemDialog, type DeleteTarget } from "./DeleteItemDialog";

'@

$oldDelete = @'
  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(false);
    const isGradeHubRow = Boolean(item.v2GradeHub?.materialGrade);
    const isV2GroupParent =
      mode === "inventory-v2" && Boolean(item.isGroup ?? item.is_group) && !isGradeHubRow;
    const confirmMsg = isV2GroupParent
      ? `Delete "${item.itemName || item.itemId}" and all sizes with no PO/GRN links? This cannot be undone.`
      : `Delete "${item.itemName || item.itemId}"? This cannot be undone.`;
    if (!window.confirm(confirmMsg)) return;
    try {
      if (isV2GroupParent) {
        await inventoryV2GroupService.deleteGroup(item.id);
      } else {
        await itemService.remove(item.id);
      }
      toast.success("Item deleted");
      onDeleted?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete item");
    }
  };


'@

$newDelete = @'
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Item ko dialog khulte waqt save karte hain, taake list refresh ho to bhi wahi item delete ho
  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(false);
    const isGradeHubRow = Boolean(item.v2GradeHub?.materialGrade);
    setDeleteTarget({
      id: item.id,
      name: String(item.itemName || item.itemId),
      isGroup: mode === "inventory-v2" && Boolean(item.isGroup ?? item.is_group) && !isGradeHubRow,
    });
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      if (deleteTarget.isGroup) {
        await inventoryV2GroupService.deleteGroup(deleteTarget.id);
      } else {
        await itemService.remove(deleteTarget.id);
      }
      toast.success("Item deleted");
      onDeleted?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete item");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };


'@

$oldEnd = @'
        document.body
      )}
    </div>

'@

$newEnd = @'
        document.body
      )}

      <DeleteItemDialog
        target={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        returnFocusRef={buttonRef}
      />
    </div>

'@

$cssCode = @'

/* change3: delete confirm dialog ki entry animation */
[data-app-alert="overlay"][data-state="open"] { animation: app-alert-fade 150ms ease-out; }
[data-app-alert="content"][data-state="open"] { animation: app-alert-in 180ms ease-out; }
@keyframes app-alert-fade { from { opacity: 0; } }
@keyframes app-alert-in { from { opacity: 0; transform: translate(-50%, -48%) scale(0.96); } }
@media (prefers-reduced-motion: reduce) {
  [data-app-alert][data-state="open"] { animation: none; }
}

'@

# ---- Step 1: pehle sab check (abhi kuch likha nahi jata) ----
foreach ($f in @($menu, $cssFile, 'frontend\package.json')) { if (-not (Test-Path (Full $f))) { Fail "$f nahi mili." } }
$menuText = ReadLf $menu
if ($menuText.Contains('DeleteItemDialog')) { Write-Host 'change3 pehle se lagi hui hai.' -ForegroundColor Yellow; exit 0 }
foreach ($f in $newFiles) { if (Test-Path (Full $f)) { Fail "$f pehle se mojood hai. Overwrite nahi karunga." } }
# here-string ke aakhir mein newline wapas lagana
$menuText = Swap $menuText ($oldImport.TrimEnd() + "`n") ($newImport.TrimEnd() + "`n") 'import'
$menuText = Swap $menuText ($oldDelete.TrimEnd() + "`n") ($newDelete.TrimEnd() + "`n") 'handleDelete'
$menuText = Swap $menuText ($oldEnd.TrimEnd() + "`n") ($newEnd.TrimEnd() + "`n") 'menu ka end'
Write-Host '[1/4] Files check ho gayin.'

# ---- Step 2: backup ----
New-Item -ItemType Directory -Force -Path $backup | Out-Null
[IO.File]::WriteAllText((Join-Path $backup '.gitignore'), "*`n", $utf8)
foreach ($f in $editFiles) {
  if (Test-Path (Full $f)) { Copy-Item (Full $f) (Join-Path $backup ($f -replace '[\\/]', '__')) -Force }
}
Write-Host '[2/4] Backup .change3-backup mein ban gaya.'

# ---- Step 3: npm packages ----
Push-Location $root
npm install '@radix-ui/react-alert-dialog@^1' '@radix-ui/react-slot@^1' --workspace=frontend --ignore-scripts
$code = $LASTEXITCODE
Pop-Location
if ($code -ne 0) {
  foreach ($f in @('frontend\package.json', 'package-lock.json')) {
    $b = Join-Path $backup ($f -replace '[\\/]', '__')
    if (Test-Path $b) { Copy-Item $b (Full $f) -Force }
  }
  Fail 'npm install fail hua. Code change nahi hua. Dev server band karke dobara chalayein.'
}
Write-Host '[3/4] Packages install ho gaye.'

# ---- Step 4: code likhna ----
WriteText $newFiles[0] $buttonCode $false
WriteText $newFiles[1] $alertCode $false
WriteText $newFiles[2] $dialogCode $false
WriteText $menu $menuText (IsCrlf $menu)
$cssCrlf = IsCrlf $cssFile
$cssText = ReadLf $cssFile
if (-not $cssText.Contains('app-alert-in')) { WriteText $cssFile ($cssText.TrimEnd() + "`n" + $cssCode) $cssCrlf }
Write-Host '[4/4] Done. change3 lag gayi.' -ForegroundColor Green