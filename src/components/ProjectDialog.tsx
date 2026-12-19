import { useState, useRef, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { ProjectFormData } from "@/types/travel";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { CalendarIcon, Plane, Upload, X, Lock, Globe, Eye, EyeOff, Image as ImageIcon, Camera, FileImage } from "lucide-react";
import { format } from "date-fns";
import { countTripDays } from "@/lib/trip-rules";
import { FREE_DAY_LIMIT } from "@/config/featureFlags";
import { zhTW } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { DateRange } from "react-day-picker";
import pencilIcon from "@/assets/pencil-icon.png";
import { saveDraft, getDraft, clearDraft, ProjectDraft } from "@/lib/draft-storage";
import { COMMON_CURRENCIES, currencyDisplayName } from "@/lib/currency";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: ProjectFormData, coverFile?: File) => void;
  initialData?: ProjectFormData;
  mode: "create" | "edit";
  projectId?: string;
}

export function ProjectDialog({
  open,
  onOpenChange,
  onSubmit,
  initialData,
  mode,
  projectId,
}: ProjectDialogProps) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [coverPreview, setCoverPreview] = useState<string | undefined>(undefined);
  const [coverFile, setCoverFile] = useState<File | undefined>();
  const [isPublic, setIsPublic] = useState(true);
  const [editPassword, setEditPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [showPublicConfirm, setShowPublicConfirm] = useState(false);
  const [showDraftAlert, setShowDraftAlert] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<ProjectDraft | null>(null);
  const [coverSheetOpen, setCoverSheetOpen] = useState(false);
  // Dual-currency settings. "" = TWD-only (existing behaviour), "custom" = user-defined.
  const [currencyCode, setCurrencyCode] = useState<string>("");
  const [customCurrencyName, setCustomCurrencyName] = useState("");
  const [rateInput, setRateInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const hasInitialized = useRef(false);

  // Password validation: 4-12 alphanumeric characters
  const validatePassword = (password: string): boolean => {
    const regex = /^[a-zA-Z0-9]{4,12}$/;
    return regex.test(password);
  };

  // Initialize form when dialog opens or initialData changes
  // Seed only on the closed -> open transition. The edit dialog receives a
  // fresh initialData object on every parent render; re-seeding on each one
  // wiped the currency / rate the user had just picked.
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && wasOpenRef.current) return;
    wasOpenRef.current = open;
    if (open) {
      // Currency settings are ALWAYS seeded from the project itself, even when a
      // draft is pending (drafts never store currency). Otherwise re-opening the
      // edit dialog with a draft would submit empty currency and clear it.
      if (initialData) {
        const isCustom = !!initialData.isCustomCurrency;
        setCurrencyCode(
          isCustom ? "custom" : (initialData.localCurrencyCode || "")
        );
        setCustomCurrencyName(isCustom ? initialData.localCurrencyName || "" : "");
        setRateInput(
          initialData.exchangeRate && initialData.exchangeRate > 0
            ? String(initialData.exchangeRate)
            : ""
        );
      }

      // Check for draft on first open
      if (!hasInitialized.current) {
        const draft = getDraft();
        if (draft) {
          // Check if draft matches current context
          const matchesContext = mode === "edit" 
            ? draft.projectId === projectId 
            : draft.projectId === undefined;
          
          if (matchesContext) {
            setPendingDraft(draft);
            setShowDraftAlert(true);
            hasInitialized.current = true;
            return;
          }
        }
        hasInitialized.current = true;
      }
      
      // Initialize with provided data
      if (initialData) {
        setName(initialData.name || "");
        setDateRange(
          initialData.startDate && initialData.endDate
            ? { from: initialData.startDate, to: initialData.endDate }
            : undefined
        );
        setCoverPreview(initialData.coverImageUrl);
        setIsPublic(initialData.isPublic || false);
        setEditPassword("");
      } else {
        resetForm();
      }
    } else {
      hasInitialized.current = false;
    }
  }, [open, initialData, mode, projectId]);


  // Auto-save draft when form changes
  const saveDraftDebounced = useCallback(() => {
    if (!open || !name.trim() || !dateRange?.from || !dateRange?.to) return;
    
    saveDraft({
      projectId: mode === "edit" ? projectId : undefined,
      name,
      startDate: dateRange.from.toISOString(),
      endDate: dateRange.to.toISOString(),
      coverImageUrl: coverPreview,
    });
  }, [open, name, dateRange, coverPreview, mode, projectId]);

  // Debounce draft saving
  useEffect(() => {
    const timer = setTimeout(saveDraftDebounced, 1000);
    return () => clearTimeout(timer);
  }, [saveDraftDebounced]);

  const resetForm = () => {
    setName("");
    setDateRange(undefined);
    setCoverPreview(undefined);
    setCoverFile(undefined);
    setIsPublic(true);
    setEditPassword("");
    setPasswordError("");
    setCurrencyCode("");
    setCustomCurrencyName("");
    setRateInput("");
  };

  const handleRestoreDraft = () => {
    if (pendingDraft) {
      setName(pendingDraft.name);
      setDateRange({
        from: new Date(pendingDraft.startDate),
        to: new Date(pendingDraft.endDate),
      });
      setCoverPreview(pendingDraft.coverImageUrl);
    }
    setShowDraftAlert(false);
    setPendingDraft(null);
  };

  const handleDiscardDraft = () => {
    clearDraft();
    setShowDraftAlert(false);
    setPendingDraft(null);
    
    // Initialize with provided data after discarding
    if (initialData) {
      setName(initialData.name || "");
      setDateRange(
        initialData.startDate && initialData.endDate
          ? { from: initialData.startDate, to: initialData.endDate }
          : undefined
      );
      setCoverPreview(initialData.coverImageUrl);
      setIsPublic(initialData.isPublic || false);
    }
  };

  const handlePublicToggle = (checked: boolean) => {
    if (checked) {
      // Show confirmation dialog before enabling public
      setShowPublicConfirm(true);
    } else {
      // Can switch back to private without confirmation
      setIsPublic(false);
      setEditPassword("");
      setPasswordError("");
    }
  };

  const confirmPublic = () => {
    setIsPublic(true);
    setShowPublicConfirm(false);
  };

  const cancelPublic = () => {
    setShowPublicConfirm(false);
  };

  const parsedRate = (() => {
    const r = Number(rateInput);
    return Number.isFinite(r) && r > 0 ? r : null;
  })();

  const isCustomCurrency = currencyCode === "custom";
  // Currency is fully optional: incomplete data simply means TWD-only.
  // Custom currency only needs a name (symbol is derived from it).
  const currencyReady =
    !!currencyCode &&
    parsedRate !== null &&
    (isCustomCurrency ? !!customCurrencyName.trim() : true);

  const handleSubmit = () => {
    if (!name.trim() || !dateRange?.from || !dateRange?.to) return;
    // Over the day limit: keep the form open with its inline message.
    if (countTripDays(dateRange.from, dateRange.to) > FREE_DAY_LIMIT) return;
    
    // Clear draft on successful submit
    clearDraft();

    const selected = COMMON_CURRENCIES.find((c) => c.code === currencyCode);

    onSubmit({
      name: name.trim(),
      startDate: dateRange.from,
      endDate: dateRange.to,
      coverImageUrl: coverPreview,
      isPublic,
      // Currency is written as an explicit set-or-clear. It never touches
      // itinerary prices.
      localCurrencyCode: currencyReady
        ? (isCustomCurrency ? customCurrencyName.trim().toUpperCase().slice(0, 8) : currencyCode)
        : null,
      localCurrencyName: currencyReady
        ? (isCustomCurrency ? customCurrencyName.trim() : currencyDisplayName(currencyCode))
        : null,
      localCurrencySymbol: currencyReady
        ? (isCustomCurrency
            ? customCurrencyName.trim().charAt(0)
            : selected?.symbol || currencyCode)
        : null,
      exchangeRate: currencyReady ? parsedRate : null,
      isCustomCurrency: currencyReady ? isCustomCurrency : null,
    }, coverFile);
    
    
    resetForm();
    onOpenChange(false);
  };

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setCoverFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setCoverPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const isNative = () => !!(window as any).Capacitor?.isNativePlatform?.();

  const dataUrlToFile = async (dataUrl: string, filename: string): Promise<File> => {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    return new File([blob], filename, { type: blob.type || "image/jpeg" });
  };

  const pickFromCameraNative = async () => {
    try {
      const { Camera, CameraResultType, CameraSource } = await import("@capacitor/camera");
      const photo = await Camera.getPhoto({
        quality: 80,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera,
      });
      if (photo.dataUrl) {
        const file = await dataUrlToFile(photo.dataUrl, `cover_${Date.now()}.jpg`);
        setCoverFile(file);
        setCoverPreview(photo.dataUrl);
      }
    } catch (e) {
      // user cancelled or error — silent
    }
  };

  const pickFromLibraryNative = async () => {
    try {
      const { Camera, CameraResultType, CameraSource } = await import("@capacitor/camera");
      const photo = await Camera.getPhoto({
        quality: 80,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Photos,
      });
      if (photo.dataUrl) {
        const file = await dataUrlToFile(photo.dataUrl, `cover_${Date.now()}.jpg`);
        setCoverFile(file);
        setCoverPreview(photo.dataUrl);
      }
    } catch (e) {
      // user cancelled or error — silent
    }
  };

  const handleTakePhoto = () => {
    setCoverSheetOpen(false);
    if (isNative()) pickFromCameraNative();
    else cameraInputRef.current?.click();
  };

  const handlePickLibrary = () => {
    setCoverSheetOpen(false);
    if (isNative()) pickFromLibraryNative();
    else fileInputRef.current?.click();
  };

  const handlePickFile = () => {
    setCoverSheetOpen(false);
    fileInputRef.current?.click();
  };

  const removeCover = () => {
    setCoverPreview(undefined);
    setCoverFile(undefined);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const days = dateRange?.from && dateRange?.to
    ? countTripDays(dateRange.from, dateRange.to)
    : 0;
  const overDayLimit = days > FREE_DAY_LIMIT;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md rounded-2xl max-h-[92dvh] sm:max-h-[90vh] overflow-hidden flex flex-col p-0 gap-0">
          <DialogHeader className="shrink-0 px-6 pt-4 pb-2 sm:pt-6 sm:pb-3 border-b border-border bg-background">
            <DialogTitle className="text-xl flex items-center justify-center gap-2">
              <img src={pencilIcon} alt="" className="w-8 h-8 object-contain" />
              {mode === "create" ? t("createProject") : t("editProject")}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-2 sm:px-6 sm:py-3">
            <div className="space-y-2.5 sm:space-y-3">
            {/* Cover Image Upload */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">{t("projectCover")}</Label>
              <div className="relative">
                <div className="h-20 sm:h-24 rounded-xl overflow-hidden bg-secondary border-2 border-dashed border-border">
                  {coverPreview ? (
                    <img
                      src={coverPreview}
                      alt={t("coverPreview")}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCoverSheetOpen(true)}
                      className="w-full h-full flex flex-col items-center justify-center bg-muted gap-2 text-muted-foreground"
                    >
                      <ImageIcon className="w-8 h-8" />
                      <span className="text-xs">{t("noCoverYet")}</span>
                    </button>
                  )}
                  {coverPreview && (
                    <button
                      type="button"
                      onClick={removeCover}
                      className="absolute top-2 right-2 p-1 bg-destructive text-destructive-foreground rounded-full hover:bg-destructive/90"
                      aria-label={t("delete")}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="absolute bottom-2 right-2 rounded-lg gap-1.5"
                  onClick={() => setCoverSheetOpen(true)}
                >
                  <Upload className="w-4 h-4" />
                  {t("uploadCover")}
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-sm font-medium">
                {t("projectName")}
              </Label>
              <Input
                id="name"
                placeholder={t("projectNamePlaceholder")}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-xl h-11 text-base"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm font-medium">
                {t("travelDate")}
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  {t("travelDateMaxHint", { max: FREE_DAY_LIMIT })}
                </span>
              </Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal h-11 rounded-xl",
                      !dateRange && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dateRange?.from ? (
                      dateRange.to ? (
                        <>
                          {format(dateRange.from, "yyyy/MM/dd", { locale: zhTW })} -{" "}
                          {format(dateRange.to, "yyyy/MM/dd", { locale: zhTW })}
                        </>
                      ) : (
                        format(dateRange.from, "yyyy/MM/dd", { locale: zhTW })
                      )
                    ) : (
                      <span>{t("selectDateRange")}</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-auto p-0"
                  align="start"
                  side="bottom"
                  sideOffset={4}
                  avoidCollisions={false}
                  collisionPadding={0}
                >
                  <Calendar
                    initialFocus
                    mode="range"
                    defaultMonth={dateRange?.from}
                    selected={dateRange}
                    onSelect={setDateRange}
                    numberOfMonths={1}
                    locale={zhTW}
                    className="pointer-events-auto"
                  />
                  {overDayLimit && (
                    <p role="alert" className="px-3 pb-3 text-sm text-destructive whitespace-pre-line">
                      {t("tripTooLongError", { max: FREE_DAY_LIMIT })}
                    </p>
                  )}
                </PopoverContent>
              </Popover>

              {days > 0 && (
                <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                  <Plane className="w-4 h-4" />
                  {days} {t("dayTrip")}
                </p>
              )}
              {overDayLimit && (
                <p role="alert" className="text-sm text-destructive whitespace-pre-line">
                  {t("tripTooLongError", { max: FREE_DAY_LIMIT })}
                </p>
              )}
            </div>

            {/* Local currency + exchange rate — compact, single row when possible */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">{t("localCurrency")}</Label>
              <div className="flex items-center gap-2">
                <Select
                  value={currencyCode || "none"}
                  onValueChange={(v) => setCurrencyCode(v === "none" ? "" : v)}
                >
                  <SelectTrigger className="rounded-xl h-11 flex-1 min-w-0">
                    <SelectValue placeholder={t("currencyNone")} />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    <SelectItem value="none">{t("currencyNone")}</SelectItem>
                    {COMMON_CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code} {currencyDisplayName(c.code)} ({c.symbol})
                      </SelectItem>
                    ))}
                    <SelectItem value="custom">{t("currencyOther")}</SelectItem>
                  </SelectContent>
                </Select>

                {!!currencyCode && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs text-muted-foreground whitespace-nowrap">1 TWD =</span>
                    <Input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      placeholder={t("exchangeRateLabel")}
                      value={rateInput}
                      onChange={(e) => setRateInput(e.target.value)}
                      className="rounded-xl h-11 text-base w-20 px-2"
                    />
                    {!isCustomCurrency && (
                      <span className="text-xs text-muted-foreground">
                        {COMMON_CURRENCIES.find((c) => c.code === currencyCode)?.symbol || currencyCode}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {!!currencyCode && parsedRate === null && (
                <p className="text-xs text-destructive">{t("exchangeRateRequiredHint")}</p>
              )}

              {isCustomCurrency && (
                <Input
                  placeholder={t("currencyNameLabel")}
                  value={customCurrencyName}
                  onChange={(e) => setCustomCurrencyName(e.target.value)}
                  className="rounded-xl h-11 text-base"
                />
              )}
            </div>

            {/* Project Visibility Toggle */}
            <div className="space-y-1.5 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {isPublic ? (
                    <Globe className="w-5 h-5 text-primary" />
                  ) : (
                    <Lock className="w-5 h-5 text-muted-foreground" />
                  )}
                  <div>
                    <Label className="text-sm font-medium">
                      {t("projectVisibility")}
                    </Label>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={cn("text-xs font-medium", !isPublic ? "text-foreground" : "text-muted-foreground")}>
                    {t("private")}
                  </span>
                  <Switch
                    checked={isPublic}
                    onCheckedChange={handlePublicToggle}
                  />
                  <span className={cn("text-xs font-medium", isPublic ? "text-foreground" : "text-muted-foreground")}>
                    {t("public")}
                  </span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground pl-8">
                {isPublic ? t("publicDescription") : t("privateDescription")}
              </p>
            </div>

            </div>
          </div>

          <DialogFooter className="shrink-0 gap-2 sm:gap-2 px-5 py-2 sm:px-6 sm:py-3 border-t border-border bg-background">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl min-h-[44px]"
            >
              {t("cancel")}
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={!name.trim() || !dateRange?.from || !dateRange?.to || overDayLimit}
              className="samoyed-button rounded-xl min-h-[44px]"
            >
              {mode === "create" ? t("createProjectBtn") : t("saveChanges")}
            </Button>
          </DialogFooter>

          <p className="text-center text-[10px] text-muted-foreground/60 px-6 pb-2 sm:pb-3 -mt-1">
            已結束的行程將於 7 天後自動清除，如需保留資料請提前備份。
          </p>
        </DialogContent>
      </Dialog>

      {/* Public confirmation dialog */}
      <AlertDialog open={showPublicConfirm} onOpenChange={setShowPublicConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmPublicTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("confirmPublicDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={cancelPublic}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction onClick={confirmPublic}>
              {t("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Draft restore alert */}
      <AlertDialog open={showDraftAlert} onOpenChange={setShowDraftAlert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("draftFound")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("draftFoundDescription")}
              {pendingDraft && (
                <span className="block mt-2 text-foreground font-medium">
                  {t("projectName")}：{pendingDraft.name}
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleDiscardDraft}>
              {t("discardDraft")}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleRestoreDraft}>
              {t("restoreDraft")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet open={coverSheetOpen} onOpenChange={setCoverSheetOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl pb-8">
          <SheetHeader className="mb-2">
            <SheetTitle className="text-center">{t("uploadCover")}</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-2 pt-2">
            <Button variant="ghost" size="lg" className="w-full justify-start gap-3 h-14 rounded-xl"
              onClick={handleTakePhoto}>
              <Camera className="w-5 h-5" />{t("takePhoto")}
            </Button>
            <Button variant="ghost" size="lg" className="w-full justify-start gap-3 h-14 rounded-xl"
              onClick={handlePickLibrary}>
              <ImageIcon className="w-5 h-5" />{t("choosePhotoLibrary")}
            </Button>
            <Button variant="ghost" size="lg" className="w-full justify-start gap-3 h-14 rounded-xl"
              onClick={handlePickFile}>
              <FileImage className="w-5 h-5" />{t("chooseFile")}
            </Button>
            <Button variant="outline" size="lg" className="w-full h-12 rounded-xl mt-2"
              onClick={() => setCoverSheetOpen(false)}>
              {t("cancel")}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
