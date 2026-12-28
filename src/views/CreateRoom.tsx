import { useEffect, useState } from "react";
import { ClassLevelFields } from "@/components/classes/ClassLevelFields";
import { useTeacherSchool } from "@/lib/proposed/teacherSchool";
import { guessFromRoom } from "@/lib/proposed/catalog";
import { useNavigate } from "@/lib/router";
import { useAuth } from "@/contexts/AuthContext";
import { useCourses } from "@/contexts/CourseContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Building, ArrowLeft } from "lucide-react";
import { toast } from "sonner";

const CreateRoom = () => {
  const { user } = useAuth();
  const { addRoom, rooms } = useCourses();
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    is_visible: true
  });
  const [loading, setLoading] = useState(false);
  const school = useTeacherSchool(user?.id);
  const [levelInfo, setLevelInfo] = useState({ level: "", subject: "", school_name: "" });
  useEffect(() => { if (school) setLevelInfo((v) => (v.school_name ? v : { ...v, school_name: school })); }, [school]);
  // Niveau / matière devinés depuis le nom tant que le professeur ne les a pas choisis
  useEffect(() => {
    const g = guessFromRoom(formData.name);
    setLevelInfo((v) => ({ ...v, level: v.level || g.level || "", subject: v.subject || g.subject || "" }));
  }, [formData.name]);
  const tr = (fr: string, ar: string, en: string) => (language === "ar" ? ar : language === "fr" ? fr : en);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const name = formData.name.trim().replace(/\s+/g, " ");
    if (!name) {
      toast.error(tr("Le nom de la classe est obligatoire", "اسم القسم مطلوب", "Class name is required"));
      return;
    }
    if (rooms.some(r => r.name.trim().toLowerCase() === name.toLowerCase())) {
      toast.error(tr("Une classe porte déjà ce nom", "يوجد قسم بهذا الاسم", "A class with this name already exists"));
      return;
    }
    if (!levelInfo.level || !levelInfo.subject) {
      toast.error(tr("Choisissez le niveau et la matière de la classe", "اختر مستوى ومادة القسم", "Choose the class level and subject"));
      return;
    }
    if (loading) return;

    setLoading(true);
    try {
      // Le contexte affiche lui-même le message de succès / d'erreur
      const ok = await addRoom({
        name,
        description: formData.description?.trim() || null,
        is_visible: formData.is_visible,
        level: levelInfo.level,
        subject: levelInfo.subject,
        school_name: levelInfo.school_name.trim() || null,
      } as any);
      if (!ok) return;
      navigate('/class-management');
    } catch (error) {
      toast.error(tr("Impossible de créer la classe", "فشل في إنشاء القسم", "Failed to create class"));
      console.error("Error creating class:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-4">
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0"
          onClick={() => navigate('/class-management')}
          aria-label={tr("Retour à la gestion des classes", "العودة إلى إدارة الأقسام", "Back to class management")}
          title={tr("Retour", "رجوع", "Back")}
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
        </Button>
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {language === "ar" ? "إنشاء قسم جديد" : t("Create New Class")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {language === "ar" 
              ? "إعداد قسم جديد لتنظيم دروسك وتلاميذك" 
              : t("Set up a new class to organize your courses and students")}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Building className="h-5 w-5 text-primary" />
            <CardTitle>
              {language === "ar" ? "تفاصيل القسم" : t("Class Details")}
            </CardTitle>
          </div>
          <CardDescription>
            {language === "ar" 
              ? "أدخل معلومات قسمك الجديد" 
              : t("Enter the information for your new class")}
          </CardDescription>
        </CardHeader>
        
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="name">
                {language === "ar" ? "اسم القسم *" : t("Class Name *")}
              </Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder={language === "ar" ? "أدخل اسم القسم..." : t("Enter class name...")}
                required
              />
            </div>

            <ClassLevelFields idPrefix="new-room" value={levelInfo} onChange={setLevelInfo} />

            <div className="space-y-2">
              <Label htmlFor="description">
                {language === "ar" ? "الوصف" : t("form.description")}
              </Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                placeholder={language === "ar" ? "أدخل وصف القسم..." : t("Enter class description...")}
                rows={3}
              />
            </div>

            <div className="flex items-center gap-2">
              <Switch
                id="visibility"
                checked={formData.is_visible}
                onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_visible: checked }))}
              />
              <Label htmlFor="visibility">
                {language === "ar" ? "إتاحة القسم لظهور التلاميذ" : t("Make class visible to students")}
              </Label>
            </div>

            <div className="flex gap-2 pt-4">
              <Button type="submit" className="flex-1" disabled={loading}>
                <Building className="h-4 w-4" />
                {loading 
                  ? (language === "ar" ? "جاري الإنشاء..." : language === "fr" ? "Création..." : "Creating...")
                  : (language === "ar" ? "إنشاء قسم" : t("Create Class"))}
              </Button>
              <Button type="button" variant="outline" onClick={() => navigate('/class-management')}>
                {language === "ar" ? "إلغاء" : t("app.cancel")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default CreateRoom;
