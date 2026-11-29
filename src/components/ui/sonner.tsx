import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import "sonner/dist/styles.css"

// The workspace is always dark, so the theme is fixed instead of read from next-themes.
// Tone shows only in the icon colour; the note itself stays a graphite panel.
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4 text-status-live" />,
        info: <InfoIcon className="size-4 text-status-active" />,
        warning: <TriangleAlertIcon className="size-4 text-status-wait" />,
        error: <OctagonXIcon className="size-4 text-destructive" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      toastOptions={{
        classNames: {
          toast: "!font-sans !text-sm",
          actionButton: "!bg-transparent !text-primary hover:!underline !underline-offset-4",
        },
      }}
      style={
        {
          "--normal-bg": "var(--color-popover)",
          "--normal-text": "var(--color-popover-foreground)",
          "--normal-border": "var(--color-line-hover)",
          "--border-radius": "var(--radius-lg)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
