import { forwardRef } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PROJECT_RETENTION_DAYS } from "@/config/featureFlags";

interface ExpiryWarningDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  daysRemaining: number;
}

// Wrapped in forwardRef so parents (e.g. Radix internals) that attach a ref
// don't trigger the "Function components cannot be given refs" warning.
export const ExpiryWarningDialog = forwardRef<HTMLDivElement, ExpiryWarningDialogProps>(
  function ExpiryWarningDialog({ open, onOpenChange, daysRemaining }, _ref) {
    const { t } = useTranslation();

    // Only a whole number inside the retention window is shown as a countdown;
    // anything else falls back to wording that cannot mislead.
    const days = Number.isInteger(daysRemaining) ? daysRemaining : -1;
    const stage =
      days === 0 ? "today"
      : days === 1 ? "tomorrow"
      : days >= 2 && days <= PROJECT_RETENTION_DAYS ? "days"
      : "generic";
    const urgent = stage === "today" || stage === "tomorrow";
    const title =
      stage === "today" ? t("expiryTitleToday")
      : stage === "tomorrow" ? t("expiryTitleTomorrow")
      : stage === "days" ? t("expiryTitleDays", { days })
      : t("expiryTitleGeneric");
    const body =
      stage === "today" ? t("expiryBodyToday")
      : stage === "tomorrow" ? t("expiryBodyTomorrow")
      : t("expiryBodyDays", { retention: PROJECT_RETENTION_DAYS });

    return (
      <AlertDialog open={open} onOpenChange={onOpenChange}>
        <AlertDialogContent className="rounded-2xl max-w-md">
          <AlertDialogHeader>
            <div className="flex justify-center mb-4">
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center"
                style={{ backgroundColor: urgent ? "#EF4444" : "#F59E0B" }}
              >
                <AlertTriangle className="w-8 h-8 text-white" />
              </div>
            </div>
            <AlertDialogTitle className="text-xl text-center">
              {title}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center text-foreground/80 whitespace-pre-line">
              {body}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction className="w-full rounded-xl">
              {t("gotIt")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  }
);
