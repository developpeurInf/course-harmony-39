
import { lazyDialog } from "@/lib/lazyDialog";
import { useState, useEffect, useRef, useMemo } from "react";
import { useAuth, UserProfile } from "@/contexts/AuthContext";
import { useCourses, Course } from "@/contexts/CourseContext";
import MultiPdfUpload from "@/components/MultiPdfUpload";
import { iosCompatibleDownload } from "@/lib/download";
import CourseMaterials from "@/components/CourseMaterials";
import { CourseCover, CourseViewerDialog } from "@/components/CourseMediaGallery";
import { saveCourseMaterials, deleteCourseMaterial } from "@/lib/courseMedia";
import type { VideoLinkDraft } from "@/components/MultiPdfUpload";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { CopySource } from "@/components/CopyToDialog";
import { Button } from "@/components/ui/button";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardFooter,
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { 
  BookOpen, 
  Eye, 
  EyeOff, 
  Edit, 
  Trash, 
  Trash2,
  Copy,
  Plus,
  Users,
  UserPlus,
  FileText,
  Calendar,
  LayoutGrid,
  LayoutList,
  Building,
  Download,
  File,
  Loader2
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useNavigate, useLocation } from "@/lib/router";
import ViewToggle from "@/components/ViewToggle";
import { useLanguage } from "@/contexts/LanguageContext";
import SearchInput from "@/components/SearchInput";
import { matchesText } from "@/lib/search";
import { StudentCourseCards, dueState } from "@/components/student/StudentWork";
import { useCourseProgress } from "@/lib/courseProgress";
import { useNow } from "@/hooks/useNow";
import { isSmallScreen } from "@/lib/device";
import { useAppSettings } from "@/contexts/AppSettingsContext";

// Fenêtres chargées à la demande (voir src/lib/lazyDialog.tsx)
const CopyToDialog = lazyDialog(() => import("@/components/CopyToDialog").then((m) => ({ default: m.CopyToDialog })), (p) => !!p.source);

const Courses = () => {
  const { user, getStudents } = useAuth();
  const { t, language } = useLanguage();
  // Modules désactivés par l'administration : raccourcis masqués
  const { feature } = useAppSettings();
  const hasExercises = feature("exercises");
  const hasExams = feature("exams");
  const { 
    rooms,
    courses, 
    exercises,
    exams,
    enrollments,
    addCourse, 
    updateCourse, 
    deleteCourse, 
    toggleCourseVisibility,
    enrollStudent,
    unenrollStudent,
    getVisibleCoursesForStudent,
    getVisibleExercisesForStudent,
    getVisibleExamsForStudent,
    getEnrolledStudents,
    refreshData,
    loading: dataLoading
  } = useCourses();
  const tr = (fr: string, ar: string, en: string) => (language === "ar" ? ar : language === "fr" ? fr : en);
  
  const location = useLocation();
  const navigate = useNavigate();
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [copySource, setCopySource] = useState<CopySource | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isEnrollDialogOpen, setIsEnrollDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "table">(() => (isSmallScreen() ? "grid" : "table"));
  const [enrolledStudents, setEnrolledStudents] = useState<any[]>([]);
  const [enrolledLoading, setEnrolledLoading] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [isEnrollingAll, setIsEnrollingAll] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedPdfFiles, setSelectedPdfFiles] = useState<File[]>([]);
  const [courseMaterials, setCourseMaterials] = useState<{[courseId: string]: any[]}>({});
  const [videoLinks, setVideoLinks] = useState<VideoLinkDraft[]>([]);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [viewerCourse, setViewerCourse] = useState<Course | null>(null);
  const coursesRef = useRef<Course[]>([]);
  coursesRef.current = courses;
  
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [roomId, setRoomId] = useState("");
  const [isVisible, setIsVisible] = useState(true);
  const [currentCourse, setCurrentCourse] = useState<Course | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [selectedRoomFilter, setSelectedRoomFilter] = useState<string>("all");
  
  const [students, setStudents] = useState<UserProfile[]>([]);
  
  const isProfessor = user?.role === "professor";
  const readProgress = useCourseProgress(isProfessor ? undefined : user?.id);
  const nowTs = useNow();
  // Liste des élèves : utile seulement à l'enseignant (dialogue d'inscription)
  useEffect(() => {
    if (!user?.id || user.role !== "professor") return;
    let cancelled = false;
    getStudents().then(list => { if (!cancelled) setStudents(list); }).catch(() => undefined);
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role]);
  
  // Parse room ID from URL query parameters
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const roomParam = params.get('room');
    if (roomParam && rooms.some(r => r.id === roomParam)) {
      setSelectedRoomFilter(roomParam);
    }
  }, [location.search, rooms]);
  
  // Update URL when filter changes
  const updateUrlWithFilter = (roomId: string) => {
    if (roomId === "all") {
      navigate('/courses');
    } else {
      navigate(`/courses?room=${roomId}`);
    }
  };
  
  const [courseSearch, setCourseSearch] = useState("");
  // Filter courses based on user role and selected room
  const userCourses = isProfessor 
    ? courses 
    : (user ? getVisibleCoursesForStudent(user.id) : []);
  
  const roomFilteredCourses = selectedRoomFilter === "all" 
    ? userCourses 
    : userCourses.filter(course => course.room_id === selectedRoomFilter);
  const displayedCourses = roomFilteredCourses.filter(course =>
    matchesText(courseSearch, course.title, course.description, (rooms.find(r => r.id === course.room_id) || {} as any).name)
  );

  // Fetch course materials
  const fetchCourseMaterials = async (courseId: string) => {
    const { data, error } = await supabase
      .from('course_materials')
      .select('*')
      .eq('course_id', courseId)
      .order('uploaded_at', { ascending: false });

    if (error) {
      console.error('Error fetching course materials:', error);
      return [];
    }
    return data || [];
  };

  // Load course materials for all courses (one request instead of one per course)
  const loadCourseMaterials = async (extraCourseId?: string) => {
    // Toujours la liste la plus récente (évite une closure périmée juste après une création)
    const ids = Array.from(new Set([...(coursesRef.current || []).map(c => c.id), ...(extraCourseId ? [extraCourseId] : [])]));
    if (ids.length === 0) return;
    const { data, error } = await supabase
      .from('course_materials')
      .select('*')
      .in('course_id', ids)
      .order('uploaded_at', { ascending: true });
    if (error) {
      console.error('Error fetching course materials:', error);
      return;
    }
    const materialsMap: {[courseId: string]: any[]} = {};
    (data || []).forEach((m: any) => {
      (materialsMap[m.course_id] = materialsMap[m.course_id] || []).push(m);
    });
    setCourseMaterials(materialsMap);
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  // Verrou synchrone : bloque les doubles / triples clics avant même le re-rendu
  const submitLockRef = useRef(false);

  // Reset form
  const resetForm = () => {
    setTitle("");
    setDescription("");
    setRoomId("");
    setIsVisible(true);
    setCurrentCourse(null);
    setSelectedStudentId("");
    setSelectedPdfFiles([]);
    setVideoLinks([]);
    setUploadProgress(null);
  };

  const uploadMaterialsFor = async (courseId: string) => {
    if (!user || (selectedPdfFiles.length === 0 && videoLinks.length === 0)) return;
    const { failed } = await saveCourseMaterials({
      courseId,
      files: selectedPdfFiles,
      links: videoLinks,
      userId: user.id,
      onProgress: (done, total) => setUploadProgress({ done, total }),
    });
    if (failed.length > 0) {
      toast.error(
        (language === "ar" ? "تعذر رفع: " : language === "fr" ? "Échec du téléversement : " : "Upload failed: ") + failed.join(", ")
      );
    }
  };

  const handleRemoveExistingMaterial = async (materialId: string) => {
    const courseId = currentCourse?.id;
    if (!courseId) return;
    const material = (courseMaterials[courseId] || []).find((m: any) => m.id === materialId);
    if (!material) return;
    const ok = await deleteCourseMaterial(material);
    if (ok) {
      setCourseMaterials(prev => ({ ...prev, [courseId]: (prev[courseId] || []).filter((m: any) => m.id !== materialId) }));
      toast.success(language === "ar" ? "تم حذف المادة" : language === "fr" ? "Support supprimé" : "Material removed");
    } else {
      toast.error(language === "ar" ? "تعذر الحذف" : language === "fr" ? "Suppression impossible" : "Could not remove");
    }
  };

  // Add new course
  const handleAddCourse = async () => {
    if (isSubmitting || submitLockRef.current) return;
    if (!title.trim()) {
      toast.error(language === "ar" ? "يرجى إدخال عنوان الدرس" : "Veuillez entrer un titre de cours");
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      // Create the course first
      const newCourse = await addCourse({
        title: title.trim(),
        description,
        is_visible: isVisible,
        room_id: roomId || undefined
      });
      if (!newCourse) {
        setIsSubmitting(false);
        return;
      }

      // Upload PDFs, images, videos and video links
      await uploadMaterialsFor(newCourse.id);

      setIsAddDialogOpen(false);
      resetForm();
      await loadCourseMaterials(newCourse.id); // Refresh materials
    } catch (err) {
      console.error('Error in handleAddCourse:', err);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Edit course
  const handleEditCourse = async () => {
    if (isSubmitting || submitLockRef.current || !currentCourse) return;
    if (!title.trim()) {
      toast.error(language === "ar" ? "يرجى إدخال عنوان الدرس" : "Veuillez entrer un titre de cours");
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const success = await updateCourse(currentCourse.id, {
        title: title.trim(),
        description,
        room_id: roomId || undefined,
        is_visible: isVisible
      });

      // Upload new materials
      if (success) {
        await uploadMaterialsFor(currentCourse.id);
        await loadCourseMaterials(currentCourse.id);
      }

      if (success) {
        setIsEditDialogOpen(false);
        resetForm();
      }
    } catch (err) {
      console.error('Error in handleEditCourse:', err);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Delete course
  const handleDeleteCourse = async () => {
    if (!currentCourse || isDeleting) return;
    setIsDeleting(true);
    try {
      const ok = await deleteCourse(currentCourse.id);
      if (ok !== false) {
        setIsDeleteDialogOpen(false);
        resetForm();
      }
    } catch (err) {
      console.error("Error deleting course:", err);
      toast.error(tr("Échec de la suppression", "فشل الحذف", "Delete failed"));
    } finally {
      setIsDeleting(false);
    }
  };

  // Open edit dialog with course data
  const openEditDialog = (course: Course) => {
    setCurrentCourse(course);
    setTitle(course.title);
    setDescription(course.description);
    setRoomId(course.room_id || "");
    setIsVisible(course.is_visible);
    setSelectedPdfFiles([]); // Reset selected files for edit
    setVideoLinks([]);
    setIsEditDialogOpen(true);
  };

  // Open delete confirmation dialog
  const openDeleteDialog = (course: Course) => {
    setCurrentCourse(course);
    setIsDeleteDialogOpen(true);
  };

  // Open enrollment dialog
  // Le dialogue s'ouvre tout de suite (squelette) puis la liste se charge
  const openEnrollDialog = async (course: Course) => {
    setCurrentCourse(course);
    setEnrolledStudents([]);
    setStudentSearch("");
    setEnrolledLoading(true);
    setIsEnrollDialogOpen(true);
    try {
      const list = await getEnrolledStudents(course.id);
      setEnrolledStudents(list);
    } finally {
      setEnrolledLoading(false);
    }
  };

  // Élèves de la classe du cours pas encore inscrits
  const notEnrolledRoomStudents = currentCourse?.room_id
    ? students.filter(st => st.room_id === currentCourse.room_id && !enrolledStudents.some(e => e.id === st.id))
    : [];

  const handleEnrollWholeClass = async () => {
    if (!currentCourse || isEnrollingAll || notEnrolledRoomStudents.length === 0) return;
    setIsEnrollingAll(true);
    try {
      const rows = notEnrolledRoomStudents.map(st => ({ course_id: currentCourse.id, student_id: st.id }));
      const { error } = await supabase.from("enrollments").insert(rows);
      if (error) {
        // Repli : inscription une par une (ignore les doublons)
        for (const st of notEnrolledRoomStudents) {
          await enrollStudent(currentCourse.id, st.id);
        }
      } else {
        toast.success(tr(
          `${rows.length} élève(s) inscrit(s)`,
          `تم تسجيل ${rows.length} تلميذ`,
          `${rows.length} student(s) enrolled`
        ));
        await refreshData(undefined, { force: true });
      }
      setEnrolledStudents(await getEnrolledStudents(currentCourse.id));
    } catch (err) {
      console.error("Error enrolling class:", err);
      toast.error(tr("Échec de l'inscription", "فشل التسجيل", "Enrollment failed"));
    } finally {
      setIsEnrollingAll(false);
    }
  };

  // Handle enrollment
  const handleEnrollStudent = async () => {
    if (currentCourse && selectedStudentId) {
      const success = await enrollStudent(currentCourse.id, selectedStudentId);
      if (success) {
        // Refresh enrolled students list
        const students = await getEnrolledStudents(currentCourse.id);
        setEnrolledStudents(students);
        setSelectedStudentId("");
      }
    }
  };

  // Handle unenrollment
  const handleUnenrollStudent = async (courseId: string, studentId: string) => {
    const success = await unenrollStudent(courseId, studentId);
    if (success && currentCourse) {
      // Refresh enrolled students list
      const students = await getEnrolledStudents(currentCourse.id);
      setEnrolledStudents(students);
    }
  };

  // Toggle course visibility
  const handleToggleVisibility = (courseId: string) => {
    toggleCourseVisibility(courseId);
  };


  // Élève : seuls les exercices / évaluations qu'il peut voir sont comptés
  const statsSource = useMemo(() => {
    if (isProfessor || !user?.id) return { exercises, exams };
    return { exercises: getVisibleExercisesForStudent(user.id), exams: getVisibleExamsForStudent(user.id) };
  }, [isProfessor, user?.id, exercises, exams, getVisibleExercisesForStudent, getVisibleExamsForStudent]);

  // Get course statistics
  const getCourseStats = (courseId: string) => {
    const courseExercises = statsSource.exercises.filter(e => e.course_id === courseId);
    const courseExams = statsSource.exams.filter(e => e.course_id === courseId);
    
    return {
      exerciseCount: courseExercises.length,
      examCount: courseExams.length
    };
  };

  // Get enrollment count for a course
  const getEnrollmentCount = (courseId: string) => {
    return enrollments.filter(e => e.course_id === courseId).length;
  };

  // Get room name from ID
  const getRoomName = (roomId?: string) => {
    if (!roomId) return tr("Sans classe", "بدون قسم", "No class");
    const room = rooms.find(r => r.id === roomId);
    return room ? room.name : tr("Classe inconnue", "قسم غير معروف", "Unknown class");
  };

  // Navigate to filtered exercises/exams for a course
  const navigateToExercises = (courseId: string) => {
    navigate(`/exercises?course=${courseId}`);
  };

  const navigateToExams = (courseId: string) => {
    navigate(`/exams?course=${courseId}`);
  };

  // Handle PDF view/download
  const handleViewPdf = (pdfUrl: string) => {
    window.open(pdfUrl, '_blank');
  };

  const handleDownloadPdf = (pdfUrl: string, courseName: string) => {
    try {
      // Seuls les caractères interdits dans un nom de fichier sont retirés (l'arabe est conservé)
      const filename = `${courseName.replace(/[\\/:*?"<>|]/g, '_').trim() || 'cours'}_supports.pdf`;
      let downloadUrl = pdfUrl;
      if (downloadUrl.includes('supabase.co/storage/v1/object/public') && !downloadUrl.includes('download=')) {
        downloadUrl += `${downloadUrl.includes('?') ? '&' : '?'}download=${encodeURIComponent(filename)}`;
      }
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      toast.error(tr("Échec du téléchargement", "فشل التحميل", "Download failed"));
    }
  };

  // Handle room filter change
  const handleRoomFilterChange = (roomId: string) => {
    setSelectedRoomFilter(roomId);
    updateUrlWithFilter(roomId);
  };

  // Set initial roomId for new course form if a room is selected
  useEffect(() => {
    if (selectedRoomFilter !== "all" && selectedRoomFilter) {
      setRoomId(selectedRoomFilter);
    }
  }, [selectedRoomFilter, isAddDialogOpen]);

  // Load course materials when courses change
  useEffect(() => {
    if (courses && courses.length > 0) {
      loadCourseMaterials();
    }
  }, [courses]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {language === "ar" ? "الدروس" : language === "fr" ? "Cours" : "Courses"}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {isProfessor 
              ? (language === "ar" ? "إدارة دروسك وتسجيلات التلاميذ" : language === "fr" ? "Gérer vos cours et les inscriptions des élèves" : "Manage your courses and student enrollments") 
              : (language === "ar" ? "عرض الدروس المسجل بها" : language === "fr" ? "Consultez les cours auxquels vous êtes inscrit" : "View courses you're enrolled in")}
          </p>
        </div>
        
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {isProfessor && (
            <ViewToggle
              view={viewMode}
              onViewChange={(view) => setViewMode(view)}
            />
          )}
          
          {isProfessor && (
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4" />
                  {language === "ar" ? "إضافة درس" : language === "fr" ? "Ajouter un cours" : "Add Course"}
                </Button>
              </DialogTrigger>
              <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>{language === "ar" ? "إضافة درس جديد" : language === "fr" ? "Ajouter un nouveau cours" : "Add New Course"}</DialogTitle>
                  <DialogDescription>
                    {language === "ar" 
                      ? "إنشاء درس جديد وإتاحته للتلاميذ." 
                      : language === "fr" 
                      ? "Créer un nouveau cours et le rendre disponible pour les élèves." 
                      : "Create a new course and make it available to students."}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="room">{language === "ar" ? "القسم (اختياري)" : language === "fr" ? "Classe (optionnel)" : "Room (Optional)"}</Label>
                    <Select value={roomId} onValueChange={setRoomId}>
                      <SelectTrigger>
                        <SelectValue placeholder={language === "ar" ? "اختر قسمًا (اختياري)" : language === "fr" ? "Sélectionner une classe (optionnel)" : "Select a room (optional)"} />
                      </SelectTrigger>
                      <SelectContent>
                        {rooms.map(room => (
                          <SelectItem key={room.id} value={room.id}>
                            {room.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="title">{language === "ar" ? "عنوان الدرس" : language === "fr" ? "Titre du cours" : "Course Title"}</Label>
                    <Input
                      id="title"
                      placeholder={language === "ar" ? "مثال: الرياضيات المتقدمة" : language === "fr" ? "ex., Notions de logique" : "e.g., Introduction to Computer Science"}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="description">{language === "ar" ? "الوصف" : language === "fr" ? "Description" : "Description"}</Label>
                    <Textarea
                      id="description"
                      placeholder={language === "ar" ? "أدخل وصف الدرس" : language === "fr" ? "Entrez la description du cours" : "Enter course description"}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={3}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{language === "ar" ? "مواد الدرس (PDF، صور، فيديوهات)" : language === "fr" ? "Supports de cours (PDF, images, vidéos)" : "Course materials (PDF, images, videos)"}</Label>
                    <MultiPdfUpload proposedKind="course"
                      onFilesChange={setSelectedPdfFiles}
                      selectedFiles={selectedPdfFiles}
                      videoLinks={videoLinks}
                      onVideoLinksChange={setVideoLinks}
                      maxFiles={20}
                      maxSizeMB={50}
                    />
                  </div>
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="visibility"
                      checked={isVisible}
                      onCheckedChange={setIsVisible}
                    />
                    <Label htmlFor="visibility">{language === "ar" ? "مرئي للتلاميذ" : language === "fr" ? "Visible pour les élèves" : "Visible to students"}</Label>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsAddDialogOpen(false)} disabled={isSubmitting}>
                    {language === "ar" ? "إلغاء" : language === "fr" ? "Annuler" : "Cancel"}
                  </Button>
                  <Button onClick={handleAddCourse} disabled={!title.trim() || isSubmitting}>
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        {uploadProgress && uploadProgress.total > 0
                          ? `${language === "ar" ? "رفع" : language === "fr" ? "Téléversement" : "Uploading"} ${Math.min(uploadProgress.done + 1, uploadProgress.total)}/${uploadProgress.total}…`
                          : (language === "ar" ? "جاري الإنشاء..." : language === "fr" ? "Création en cours..." : "Creating...")}
                      </>
                    ) : (
                      language === "ar" ? "إنشاء الدرس" : language === "fr" ? "Créer le cours" : "Create Course"
                    )}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* Barre d'outils : recherche, filtre par classe, nombre de résultats */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <SearchInput
        value={courseSearch}
        onChange={setCourseSearch}
        placeholder={language === "ar" ? "ابحث عن درس بالعنوان أو الوصف أو القسم…" : language === "fr" ? "Rechercher un cours (titre, description, classe)…" : "Search a course (title, description, class)…"}
        className="sm:max-w-sm"
      />

      {isProfessor && (
        <>
          <div className="w-full sm:w-56">
            <Select value={selectedRoomFilter} onValueChange={handleRoomFilterChange}>
              <SelectTrigger className="h-9">
                <SelectValue placeholder={language === "ar" ? "تصفية حسب القسم" : language === "fr" ? "Filtrer par classe" : "Filter by room"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{language === "ar" ? "جميع الأقسام" : language === "fr" ? "Toutes les classes" : "All Rooms"}</SelectItem>
                {rooms.map(room => (
                  <SelectItem key={room.id} value={room.id}>
                    {room.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="text-xs text-muted-foreground sm:ms-auto">
            {language === "ar"
              ? `عرض ${displayedCourses.length} من الدروس${selectedRoomFilter !== "all" ? " في " + getRoomName(selectedRoomFilter) : ""}`
              : language === "fr"
              ? `Affichage de ${displayedCourses.length} ${displayedCourses.length > 1 ? "cours" : "cours"}${selectedRoomFilter !== "all" ? " dans " + getRoomName(selectedRoomFilter) : ""}`
              : `Showing ${displayedCourses.length} ${displayedCourses.length === 1 ? "course" : "courses"}${selectedRoomFilter !== "all" ? " in " + getRoomName(selectedRoomFilter) : ""}`}
          </p>
        </>
      )}
      </div>
      
      {/* Course count for students */}
      {!isProfessor && (
        <div className="flex justify-between items-center">
          <p className="text-sm text-muted-foreground">
            {language === "ar"
              ? `أنت مسجل في ${displayedCourses.length} ${displayedCourses.length === 1 ? "درس" : "دروس"}`
              : language === "fr"
              ? `Vous êtes inscrit à ${displayedCourses.length} ${displayedCourses.length > 1 ? "cours" : "cours"}`
              : `You are enrolled in ${displayedCourses.length} ${displayedCourses.length === 1 ? "course" : "courses"}`}
          </p>
        </div>
      )}

      {dataLoading && userCourses.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true" aria-label={tr("Chargement…", "جارٍ التحميل…", "Loading…")}>
          {[0, 1, 2].map(i => (
            <div key={i} className="rounded-lg border overflow-hidden">
              <div className="h-32 bg-muted motion-safe:animate-pulse" />
              <div className="p-4 space-y-2">
                <div className="h-4 w-2/3 rounded bg-muted motion-safe:animate-pulse" />
                <div className="h-3 w-full rounded bg-muted motion-safe:animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : displayedCourses.length > 0 ? (
        !isProfessor ? (
          <StudentCourseCards
            tr={tr}
            items={displayedCourses.map((course) => {
              const courseExercises = statsSource.exercises.filter((e) => e.course_id === course.id && e.is_visible);
              const states = courseExercises.map((e) => dueState(e, nowTs));
              return {
                id: course.id,
                title: course.title,
                description: course.description,
                roomName: course.room_id ? getRoomName(course.room_id) : undefined,
                cover: <CourseCover materials={courseMaterials[course.id] || []} title={course.title} heightPct={38} />,
                resources: (courseMaterials[course.id] || []).length,
                exercises: courseExercises.length,
                pending: states.filter((st) => st !== "none").length,
                late: states.filter((st) => st === "late").length,
                exams: statsSource.exams.filter((e) => e.course_id === course.id).length,
                readAt: readProgress[course.id] ? readProgress[course.id].read_at : undefined,
              };
            })}
          />
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedCourses.map((course) => {
              const stats = getCourseStats(course.id);
              const enrollmentCount = getEnrollmentCount(course.id);
              
              return (
                <Card key={course.id} className="overflow-hidden card-hover flex flex-col justify-between">
                  <CourseCover
                    materials={courseMaterials[course.id] || []}
                    title={course.title}
                    onClick={() => setViewerCourse(course)}
                  />
                  <CardHeader className="p-4 sm:p-6 pb-3 sm:pb-3">
                    <div className="flex justify-between items-start gap-2">
                      <CardTitle className="font-semibold truncate" title={course.title}>
                        {course.title}
                      </CardTitle>
                      {!course.is_visible && (
                        <Badge variant="outline" className="shrink-0">{language === "ar" ? "مخفي" : language === "fr" ? "Masqué" : "Hidden"}</Badge>
                      )}
                    </div>
                    <CardDescription className="mt-1.5 line-clamp-2 text-xs sm:text-sm">
                      {course.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0 pb-3 sm:pb-3 flex-1">
                    <div className="space-y-2">
                      {isProfessor && (
                        <div className="flex justify-between items-center text-xs sm:text-sm">
                          <div className="flex items-center text-muted-foreground">
                            <Users className="h-4 w-4 mr-1 rtl:mr-0 rtl:ml-1 shrink-0" />
                            <span>{enrollmentCount} {language === "ar" ? "تلاميذ" : language === "fr" ? (enrollmentCount > 1 ? "élèves" : "élève") : (enrollmentCount === 1 ? "student" : "students")}</span>
                          </div>
                        </div>
                      )}
                      
                      {course.room_id && (
                        <div className="flex items-center text-xs sm:text-sm text-muted-foreground">
                          <Building className="h-4 w-4 mr-1 rtl:mr-0 rtl:ml-1 shrink-0" />
                          <span className="truncate">{language === "ar" ? "القسم: " : language === "fr" ? "Classe : " : "Room: "}{getRoomName(course.room_id)}</span>
                        </div>
                      )}
                      
                      <div className="flex flex-wrap gap-2 mt-3">
                        {!isProfessor && (
                          <Button
                            size="sm"
                            className="h-9 text-xs px-3 gap-1.5 font-semibold"
                            onClick={() => setViewerCourse(course)}
                          >
                            <BookOpen className="h-4 w-4" />
                            {tr("Ouvrir le cours", "فتح الدرس", "Open course")}
                          </Button>
                        )}
                        {hasExercises && (
                        <Button 
                          variant="outline" 
                          size="sm" 
                          className="h-9 text-xs px-2.5"
                          onClick={() => navigateToExercises(course.id)}
                        >
                          <FileText className="h-3.5 w-3.5 mr-1 rtl:mr-0 rtl:ml-1" />
                          {stats.exerciseCount} {language === "ar" ? "تمارين" : language === "fr" ? (stats.exerciseCount > 1 ? "Exercices" : "Exercice") : (stats.exerciseCount === 1 ? "Exercise" : "Exercises")}
                        </Button>
                        )}
                        {hasExams && (
                        <Button 
                          variant="outline" 
                          size="sm" 
                          className="h-9 text-xs px-2.5"
                          onClick={() => navigateToExams(course.id)}
                        >
                          <Calendar className="h-3.5 w-3.5 mr-1 rtl:mr-0 rtl:ml-1" />
                          {stats.examCount} {language === "ar" ? "امتحانات" : language === "fr" ? (stats.examCount > 1 ? "Examens" : "Examen") : (stats.examCount === 1 ? "Exam" : "Exams")}
                        </Button>
                        )}
                        {(course.pdf_url || (courseMaterials[course.id] && courseMaterials[course.id].length > 0)) && (
                          courseMaterials[course.id] && courseMaterials[course.id].length > 0 ? (
                            <CourseMaterials 
                              materials={courseMaterials[course.id]} 
                              compact={true}
                              title={course.title}
                              description={course.description}
                            />
                          ) : course.pdf_url ? (
                            <Button 
                              variant="outline" 
                              size="sm" 
                              className="h-9 text-xs px-2.5"
                              onClick={() => handleViewPdf(course.pdf_url!)}
                            >
                              <File className="h-3.5 w-3.5 mr-1" />
                              {language === "ar" ? "المواد" : language === "fr" ? "Supports" : "Materials"}
                            </Button>
                          ) : null
                        )}
                      </div>
                    </div>
                  </CardContent>
                  {isProfessor && (
                    <CardFooter className="border-t bg-muted/30 px-3 sm:px-6 py-2.5 sm:py-3">
                      <div className="flex items-center justify-between w-full flex-wrap gap-2">
                        <Button 
                          variant="ghost" 
                          size="icon"
                          className="h-9 w-9"
                          onClick={() => handleToggleVisibility(course.id)}
                          title={course.is_visible 
                            ? (language === "ar" ? "إخفاء عن التلاميذ" : language === "fr" ? "Masquer pour les élèves" : "Hide from students") 
                            : (language === "ar" ? "إظهار للتلاميذ" : language === "fr" ? "Rendre visible aux élèves" : "Make visible to students")}
                          aria-label={course.is_visible 
                            ? (language === "ar" ? "إخفاء عن التلاميذ" : language === "fr" ? "Masquer pour les élèves" : "Hide from students") 
                            : (language === "ar" ? "إظهار للتلاميذ" : language === "fr" ? "Rendre visible aux élèves" : "Make visible to students")}
                        >
                          {course.is_visible ? (
                            <EyeOff className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <Eye className="h-4 w-4 text-muted-foreground" />
                          )}
                        </Button>
                        <div className="flex items-center gap-1 sm:gap-2">
                          <Button 
                            variant="ghost" 
                            size="icon"
                            className="h-9 w-9"
                            onClick={() => openEnrollDialog(course)}
                            title={language === "ar" ? "إدارة التلاميذ" : language === "fr" ? "Gérer les élèves" : "Manage students"}
                            aria-label={language === "ar" ? "إدارة التلاميذ" : language === "fr" ? "Gérer les élèves" : "Manage students"}
                          >
                            <Users className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="icon"
                            className="h-9 w-9"
                            onClick={() => openEditDialog(course)}
                            title={language === "ar" ? "تعديل الدرس" : language === "fr" ? "Modifier le cours" : "Edit course"}
                            aria-label={language === "ar" ? "تعديل الدرس" : language === "fr" ? "Modifier le cours" : "Edit course"}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="icon"
                            className="h-9 w-9"
                            onClick={() => setCopySource({ kind: "course", id: course.id, title: course.title, parentId: course.room_id })}
                            title={tr("Copier vers une classe", "نسخ إلى قسم", "Copy to a class")}
                            aria-label={tr("Copier vers une classe", "نسخ إلى قسم", "Copy to a class")}
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="icon"
                            className="h-9 w-9 text-destructive hover:text-muted-foreground hover:text-destructive"
                            onClick={() => openDeleteDialog(course)}
                            title={language === "ar" ? "حذف الدرس" : language === "fr" ? "Supprimer le cours" : "Delete course"}
                            aria-label={language === "ar" ? "حذف الدرس" : language === "fr" ? "Supprimer le cours" : "Delete course"}
                          >
                            <Trash className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </CardFooter>
                  )}
                </Card>
              );
            })}
          </div>
        ) : (
          <div className="app-table-wrap">
            <table className="app-table w-full text-sm min-w-[720px]">
              <thead>
                <tr>
                  <th className="p-3.5 text-start font-semibold">{language === "ar" ? "الدرس" : language === "fr" ? "Cours" : "Course"}</th>
                  <th className="p-3.5 text-start font-semibold">{language === "ar" ? "المواد" : language === "fr" ? "Supports" : "Materials"}</th>
                  <th className="p-3.5 text-start font-semibold">{language === "ar" ? "القسم" : language === "fr" ? "Classe" : "Room"}</th>
                  {isProfessor && <th className="p-3.5 text-start font-semibold">{language === "ar" ? "التلاميذ" : language === "fr" ? "Élèves" : "Students"}</th>}
                  <th className="p-3.5 text-start font-semibold">{language === "ar" ? "التمارين" : language === "fr" ? "Exercices" : "Exercises"}</th>
                  <th className="p-3.5 text-start font-semibold">{language === "ar" ? "الامتحانات" : language === "fr" ? "Examens" : "Exams"}</th>
                  {isProfessor && <th className="p-3.5 text-start font-semibold">{language === "ar" ? "الرؤية" : language === "fr" ? "Statut" : "Status"}</th>}
                  {isProfessor && <th className="p-3.5 text-start font-semibold">{language === "ar" ? "الإجراءات" : language === "fr" ? "Actions" : "Actions"}</th>}
                </tr>
              </thead>
              <tbody>
                {displayedCourses.map((course) => {
                  const stats = getCourseStats(course.id);
                  const enrollmentCount = getEnrollmentCount(course.id);
                  const materials = courseMaterials[course.id] || [];
                  
                  return (
                    <tr key={course.id}>
                      <td className="p-3.5 max-w-[220px]">
                        <div>
                          <button type="button" onClick={() => setViewerCourse(course)} className="min-h-[40px] py-2 text-start font-semibold text-sm line-clamp-1 hover:text-primary hover:underline">{course.title}</button>
                          {course.description && (
                            <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{course.description}</p>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5">
                        {materials.length > 0 ? (
                          <CourseMaterials materials={materials} compact={true} title={course.title} description={course.description} />
                        ) : (
                          <span className="text-xs text-muted-foreground italic">
                            {language === "ar" ? "لا توجد مواد" : language === "fr" ? "Aucun support" : "No materials"}
                          </span>
                        )}
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Building className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate max-w-[120px]">
                            {course.room_id ? getRoomName(course.room_id) : "—"}
                          </span>
                        </div>
                      </td>
                      {isProfessor && (
                        <td className="p-3.5">
                          <div className="flex items-center gap-1 text-xs">
                            <Users className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                            <span>{enrollmentCount}</span>
                          </div>
                        </td>
                      )}
                      <td className="p-3.5">
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => navigateToExercises(course.id)}
                          disabled={!hasExercises}
                          className="h-9 text-xs px-2.5"
                          aria-label={`${tr("Exercices", "التمارين", "Exercises")} : ${stats.exerciseCount}`}
                        >
                          <FileText className="h-3.5 w-3.5 mr-1 rtl:mr-0 rtl:ml-1 text-muted-foreground" />
                          {stats.exerciseCount}
                        </Button>
                      </td>
                      <td className="p-3.5">
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => navigateToExams(course.id)}
                          disabled={!hasExams}
                          className="h-9 text-xs px-2.5"
                          aria-label={`${tr("Examens", "الامتحانات", "Exams")} : ${stats.examCount}`}
                        >
                          <Calendar className="h-3.5 w-3.5 mr-1 rtl:mr-0 rtl:ml-1 text-muted-foreground" />
                          {stats.examCount}
                        </Button>
                      </td>
                      {isProfessor && (
                        <td className="p-3.5">
                          <Badge 
                            variant={course.is_visible ? "default" : "secondary"} 
                            className="text-[11px] px-2 py-0.5 font-medium"
                          >
                            {course.is_visible 
                              ? (language === "ar" ? "مرئي" : "Visible") 
                              : (language === "ar" ? "مخفي" : language === "fr" ? "Masqué" : "Hidden")}
                          </Badge>
                        </td>
                      )}
                      {isProfessor && (
                        <td className="p-3.5">
                          <div className="flex items-center gap-1">
                            <Button 
                              variant="ghost" 
                              size="icon"
                              className="h-9 w-9"
                              onClick={() => handleToggleVisibility(course.id)}
                              title={course.is_visible ? tr("Masquer pour les élèves", "إخفاء عن التلاميذ", "Hide from students") : tr("Rendre visible aux élèves", "إظهار للتلاميذ", "Make visible to students")}
                              aria-label={course.is_visible ? tr("Masquer pour les élèves", "إخفاء عن التلاميذ", "Hide from students") : tr("Rendre visible aux élèves", "إظهار للتلاميذ", "Make visible to students")}
                            >
                              {course.is_visible ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9"
                              onClick={() => openEnrollDialog(course)}
                              title={tr("Inscrire des élèves", "تسجيل تلاميذ", "Enroll students")}
                              aria-label={tr("Inscrire des élèves", "تسجيل تلاميذ", "Enroll students")}
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9"
                              onClick={() => openEditDialog(course)}
                              title={tr("Modifier", "تعديل", "Edit")}
                              aria-label={tr("Modifier", "تعديل", "Edit")}
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9"
                              onClick={() => setCopySource({ kind: "course", id: course.id, title: course.title, parentId: course.room_id })}
                              title={tr("Copier vers une classe", "نسخ إلى قسم", "Copy to a class")}
                              aria-label={tr("Copier vers une classe", "نسخ إلى قسم", "Copy to a class")}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 text-muted-foreground hover:text-destructive"
                              onClick={() => openDeleteDialog(course)}
                              title={tr("Supprimer", "حذف", "Delete")}
                              aria-label={tr("Supprimer", "حذف", "Delete")}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="flex flex-col items-center justify-center py-12 border rounded-lg bg-muted/30">
          <h3 className="text-xl font-medium">
            {language === "ar" ? "لم يتم العثور على دروس" : language === "fr" ? "Aucun cours trouvé" : "No courses found"}
          </h3>
          <p className="text-muted-foreground text-center max-w-md mt-2">
            {language === "ar"
              ? isProfessor
                ? selectedRoomFilter !== "all"
                  ? `لا توجد دروس في ${getRoomName(selectedRoomFilter)} بعد.`
                  : "لم تقم بإنشاء أي دروس بعد. أضف أول درس للبدء."
                : selectedRoomFilter !== "all"
                  ? `أنت غير مسجل في أي دروس في ${getRoomName(selectedRoomFilter)}.`
                  : "لم تسجل في أي دروس بعد. تواصل مع أستاذك للتسجيل."
              : language === "fr"
              ? isProfessor
                ? selectedRoomFilter !== "all"
                  ? `Il n'y a pas encore de cours dans ${getRoomName(selectedRoomFilter)}.`
                  : "Vous n'avez pas encore créé de cours. Ajoutez votre premier cours pour commencer."
                : selectedRoomFilter !== "all"
                  ? `Vous n'êtes inscrit à aucun cours dans ${getRoomName(selectedRoomFilter)}.`
                  : "Vous n'êtes inscrit à aucun cours pour le moment. Contactez votre professeur."
              : isProfessor 
                ? selectedRoomFilter !== "all"
                  ? `There are no courses in ${getRoomName(selectedRoomFilter)} yet.`
                  : "You haven't created any courses yet. Add your first course to get started."
                : selectedRoomFilter !== "all"
                  ? `You are not enrolled in any courses in ${getRoomName(selectedRoomFilter)}.`
                  : "You are not enrolled in any courses yet. Contact your professor for enrollment."}
          </p>
          {isProfessor && (
            <Button className="mt-4" onClick={() => setIsAddDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              {language === "ar"
                ? selectedRoomFilter !== "all"
                  ? `إضافة درس إلى ${getRoomName(selectedRoomFilter)}`
                  : "إضافة أول درس"
                : language === "fr"
                ? selectedRoomFilter !== "all"
                  ? `Ajouter un cours à ${getRoomName(selectedRoomFilter)}`
                  : "Ajouter votre premier cours"
                : selectedRoomFilter !== "all" 
                  ? `Add Course to ${getRoomName(selectedRoomFilter)}`
                  : "Add Your First Course"}
            </Button>
          )}
        </div>
      )}
      
      {/* Edit Course Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{language === "ar" ? "تعديل الدرس" : language === "fr" ? "Modifier le cours" : "Edit Course"}</DialogTitle>
            <DialogDescription>
              {language === "ar" ? "تحديث تفاصيل الدرس والرؤية." : language === "fr" ? "Mettre à jour les détails du cours et sa visibilité." : "Update the course details and visibility."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-room">{language === "ar" ? "القسم (اختياري)" : language === "fr" ? "Classe (optionnel)" : "Room (Optional)"}</Label>
              <Select value={roomId} onValueChange={setRoomId}>
                <SelectTrigger>
                  <SelectValue placeholder={language === "ar" ? "اختر قسمًا (اختياري)" : language === "fr" ? "Sélectionner une classe (optionnel)" : "Select a room (optional)"} />
                </SelectTrigger>
                <SelectContent>
                  {rooms.map(room => (
                    <SelectItem key={room.id} value={room.id}>
                      {room.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-title">{language === "ar" ? "عنوان الدرس" : language === "fr" ? "Titre du cours" : "Course Title"}</Label>
              <Input
                id="edit-title"
                placeholder={language === "ar" ? "عنوان الدرس" : language === "fr" ? "Titre du cours" : "Course title"}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-description">{language === "ar" ? "الوصف" : language === "fr" ? "Description" : "Description"}</Label>
              <Textarea
                id="edit-description"
                placeholder={language === "ar" ? "وصف الدرس" : language === "fr" ? "Description du cours" : "Course description"}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <Label>{language === "ar" ? "مواد الدرس (PDF، صور، فيديوهات)" : language === "fr" ? "Supports de cours (PDF, images, vidéos)" : "Course materials (PDF, images, videos)"}</Label>
              <MultiPdfUpload proposedKind="course"
                onFilesChange={setSelectedPdfFiles}
                selectedFiles={selectedPdfFiles}
                videoLinks={videoLinks}
                onVideoLinksChange={setVideoLinks}
                maxFiles={20}
                maxSizeMB={50}
                existingFiles={courseMaterials[currentCourse?.id || ''] || []}
                onRemoveExisting={handleRemoveExistingMaterial}
              />
            </div>
            <div className="flex items-center space-x-2">
              <Switch
                id="edit-visibility"
                checked={isVisible}
                onCheckedChange={setIsVisible}
              />
              <Label htmlFor="edit-visibility">{language === "ar" ? "مرئي للتلاميذ" : language === "fr" ? "Visible pour les élèves" : "Visible to students"}</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)} disabled={isSubmitting}>
              {language === "ar" ? "إلغاء" : language === "fr" ? "Annuler" : "Cancel"}
            </Button>
            <Button onClick={handleEditCourse} disabled={!title.trim() || isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  {uploadProgress && uploadProgress.total > 0
                    ? `${language === "ar" ? "رفع" : language === "fr" ? "Téléversement" : "Uploading"} ${Math.min(uploadProgress.done + 1, uploadProgress.total)}/${uploadProgress.total}…`
                    : (language === "ar" ? "جاري الحفظ..." : language === "fr" ? "Enregistrement..." : "Saving...")}
                </>
              ) : (
                language === "ar" ? "حفظ التغييرات" : language === "fr" ? "Enregistrer les modifications" : "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Course Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={(o) => { if (!isDeleting) setIsDeleteDialogOpen(o); }}>
        <DialogContent className="w-[95vw] max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{language === "ar" ? "حذف الدرس" : language === "fr" ? "Supprimer le cours" : "Delete Course"}</DialogTitle>
            <DialogDescription>
              {language === "ar"
                ? `هل أنت متأكد من رغبتك في حذف ${currentCourse?.title}؟ لا يمكن التراجع عن هذا الإجراء وسيتم حذف جميع التمارين والامتحانات المرتبطة به.`
                : language === "fr"
                ? `Êtes-vous sûr de vouloir supprimer "${currentCourse?.title}" ? Cette action est irréversible et supprimera tous les exercices et examens associés.`
                : `Are you sure you want to delete ${currentCourse?.title}? This action cannot be undone and will also delete all associated exercises and exams.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>
              {language === "ar" ? "إلغاء" : language === "fr" ? "Annuler" : "Cancel"}
            </Button>
            <Button variant="destructive" onClick={handleDeleteCourse} disabled={isDeleting} className="gap-2">
              {isDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
              {language === "ar" ? "حذف الدرس" : language === "fr" ? "Supprimer le cours" : "Delete Course"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Enrollment Dialog */}
      <Dialog open={isEnrollDialogOpen} onOpenChange={setIsEnrollDialogOpen}>
        <DialogContent className="w-[95vw] max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{language === "ar" ? "إدارة التلاميذ" : language === "fr" ? "Gérer les élèves" : "Manage Students"}</DialogTitle>
            <DialogDescription>
              {language === "ar" 
                ? `تسجيل أو إلغاء تسجيل التلاميذ في ${currentCourse?.title}.` 
                : language === "fr" 
                ? `Inscrire ou désinscrire des élèves pour "${currentCourse?.title}".` 
                : `Enroll or unenroll students for ${currentCourse?.title}.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {/* Toute la classe */}
            {currentCourse?.room_id && (
              <Button
                variant="outline"
                className="w-full h-10 gap-2"
                onClick={handleEnrollWholeClass}
                disabled={enrolledLoading || isEnrollingAll || notEnrolledRoomStudents.length === 0}
              >
                {isEnrollingAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
                {tr("Inscrire toute la classe", "تسجيل القسم بأكمله", "Enroll the whole class")}
                {notEnrolledRoomStudents.length > 0 && <span className="text-muted-foreground">({notEnrolledRoomStudents.length})</span>}
              </Button>
            )}
            {/* Add student */}
            <div className="space-y-2">
              <Label htmlFor="enroll-student-search">{language === "ar" ? "إضافة تلميذ" : language === "fr" ? "Ajouter un élève" : "Add student"}</Label>
              <Input
                id="enroll-student-search"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder={tr("Rechercher un élève…", "ابحث عن تلميذ…", "Search a student…")}
                className="h-10"
              />
              <div className="flex gap-2">
                <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={language === "ar" ? "اختر تلميذًا" : language === "fr" ? "Sélectionner un élève" : "Select a student"} />
                  </SelectTrigger>
                  <SelectContent>
                    {students.filter(student => 
                      !enrolledStudents.some(enrolled => enrolled.id === student.id) &&
                      matchesText(studentSearch, student.name, student.username, student.email)
                    ).map(student => (
                      <SelectItem key={student.id} value={student.id}>
                        {student.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button 
                  onClick={handleEnrollStudent} 
                  disabled={!selectedStudentId}
                  size="icon"
                  className="h-10 w-10 shrink-0"
                  aria-label={tr("Inscrire l'élève", "تسجيل التلميذ", "Enroll student")}
                  title={tr("Inscrire l'élève", "تسجيل التلميذ", "Enroll student")}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
            
            {/* Enrolled students */}
            <div className="space-y-2">
              <Label>{language === "ar" ? "التلاميذ المسجلون" : language === "fr" ? "Élèves inscrits" : "Enrolled students"}</Label>
              <div className="border rounded-md overflow-hidden">
                {enrolledLoading ? (
                  <div className="p-3 space-y-2" aria-busy="true">
                    {[0, 1, 2].map(i => <div key={i} className="h-5 rounded bg-muted motion-safe:animate-pulse" />)}
                  </div>
                ) : enrolledStudents.length === 0 ? (
                  <div className="p-3 text-center text-muted-foreground">
                    {language === "ar" ? "لم يتم تسجيل أي تلميذ بعد" : language === "fr" ? "Aucun élève inscrit pour le moment" : "No students enrolled yet"}
                  </div>
                ) : (
                  <ul className="divide-y">
                    {enrolledStudents.map(student => (
                      <li key={student.id} className="flex justify-between items-center p-3">
                        <span>{student.name}</span>
                        <Button 
                          variant="ghost" 
                          size="icon"
                          className="h-9 w-9"
                          onClick={() => currentCourse && handleUnenrollStudent(currentCourse.id, student.id)}
                          aria-label={`${tr("Désinscrire", "إلغاء تسجيل", "Unenroll")} ${student.name}`}
                          title={`${tr("Désinscrire", "إلغاء تسجيل", "Unenroll")} ${student.name}`}
                        >
                          <Trash className="h-4 w-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setIsEnrollDialogOpen(false)}>
              {language === "ar" ? "تم" : language === "fr" ? "Terminer" : "Done"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CourseViewerDialog
        open={!!viewerCourse}
        onOpenChange={(o) => { if (!o) setViewerCourse(null); }}
        title={viewerCourse?.title || ""}
        description={viewerCourse?.description}
        subtitle={viewerCourse?.room_id ? getRoomName(viewerCourse.room_id) : undefined}
        materials={viewerCourse ? (courseMaterials[viewerCourse.id] || []) : []}
      />
      <CopyToDialog source={copySource} onClose={() => setCopySource(null)} onDone={() => refreshData(undefined, { force: true })} tr={tr} />
    </div>
  );
};

export default Courses;
