set local check_function_bodies = off;
set local client_min_messages = warning;
set local row_security = off;
set local search_path = '';
-- Data for Name: permissions; Type: TABLE DATA; Schema: public; Owner: -

INSERT INTO public.permissions VALUES
	('diagnostic.use', 'diagnostic', 'Utiliser l''évaluation diagnostique', 'استعمال التقويم التشخيصي', 'Use diagnostic assessment', 'feature', true, 290),
	('diagnostic.template1', 'diagnostic', 'Modèle de rapport 1', 'نموذج التقرير 1', 'Report template 1', 'feature', true, 300),
	('diagnostic.template2', 'diagnostic', 'Modèle de rapport 2', 'نموذج التقرير 2', 'Report template 2', 'feature', true, 310),
	('diagnostic.charts', 'diagnostic', 'Bibliothèque de graphiques', 'مكتبة المبيانات', 'Chart library', 'feature', true, 320),
	('diagnostic.export_pdf', 'diagnostic', 'Export PDF / impression du rapport', 'تصدير PDF / طباعة التقرير', 'Export / print report', 'feature', false, 330),
	('reports.view', 'reports', 'Tableaux de bord et rapports', 'لوحات القيادة والتقارير', 'Dashboards and reports', 'feature', false, 340),
	('reports.export', 'reports', 'Exporter les rapports', 'تصدير التقارير', 'Export reports', 'feature', false, 350),
	('profile.edit', 'account', 'Modifier son profil et sa photo', 'تعديل الملف الشخصي والصورة', 'Edit profile', 'feature', true, 370),
	('settings.edit', 'account', 'Paramètres de l''application', 'إعدادات التطبيق', 'App settings', 'feature', true, 380),
	('classes.max', 'quota', 'Nombre de classes', 'عدد الأقسام', 'Number of classes', 'quota', true, 390),
	('students.max', 'quota', 'Nombre d''élèves (toutes classes)', 'عدد التلاميذ', 'Number of students', 'quota', true, 400),
	('storage.max_mb', 'quota', 'Stockage des fichiers (Mo)', 'مساحة التخزين (م.ب)', 'File storage (MB)', 'quota', true, 410),
	('video.max_mb', 'quota', 'Taille max d''une vidéo (Mo)', 'الحجم الأقصى للفيديو (م.ب)', 'Max video size (MB)', 'quota', true, 420),
	('quiz.max_per_month', 'quota', 'Quiz et examens créés par mois', 'الاختبارات المنشأة شهريا', 'Quizzes created per month', 'quota', true, 430),
	('admin.teachers.manage', 'admin', 'Gérer les professeurs', 'تدبير الأساتذة', 'Manage teachers', 'admin', true, 440),
	('admin.plans.manage', 'admin', 'Gérer les offres', 'تدبير العروض', 'Manage plans', 'admin', true, 450),
	('admin.subscriptions.manage', 'admin', 'Gérer les abonnements', 'تدبير الاشتراكات', 'Manage subscriptions', 'admin', true, 460),
	('admin.payments.manage', 'admin', 'Gérer les paiements', 'تدبير الأداءات', 'Manage payments', 'admin', true, 470),
	('admin.overrides.manage', 'admin', 'Gérer les habilitations par professeur', 'تدبير صلاحيات الأستاذ', 'Manage teacher permissions', 'admin', true, 480),
	('admin.audit.view', 'admin', 'Consulter le journal', 'الاطلاع على السجل', 'View audit log', 'admin', false, 490),
	('admin.roles.manage', 'admin', 'Gérer l''équipe d''administration', 'تدبير فريق الإدارة', 'Manage admin team', 'admin', true, 500),
	('admin.settings.manage', 'admin', 'Personnaliser l''application', 'تخصيص التطبيق', 'Customize the app', 'admin', true, 999),
	('class.view', 'classManagement', 'Voir ses classes', 'عرض أقسامه', 'View classes', 'feature', false, 10),
	('diagnostic.template3', 'diagnostic', 'Modèle 3 : analyse des acquis et plan de remédiation', 'النموذج 3: تحليل النتائج وخطة الدعم', 'Template 3: analysis and remediation plan', 'feature', true, 311),
	('diagnostic.template4', 'diagnostic', 'Modèle 4 : groupes de besoin (listes nominatives)', 'النموذج 4: لوائح فئات الدعم', 'Template 4: need-based groups', 'feature', true, 312),
	('ai.diagnostic', 'diagnostic', 'Analyse de l''évaluation diagnostique par l''IA', 'تحليل التقويم التشخيصي بالذكاء الاصطناعي', 'AI analysis of the diagnostic assessment', 'feature', true, 313),
	('class.create', 'classManagement', 'Créer une classe', 'إنشاء قسم', 'Create a class', 'feature', true, 20),
	('class.edit', 'classManagement', 'Renommer / modifier une classe', 'تعديل قسم', 'Edit a class', 'feature', true, 30),
	('class.clear', 'classManagement', 'Vider une classe', 'إفراغ قسم', 'Empty a class', 'feature', true, 40),
	('class.delete', 'classManagement', 'Supprimer une classe', 'حذف قسم', 'Delete a class', 'feature', true, 50),
	('student.view', 'students', 'Voir les élèves', 'عرض التلاميذ', 'View students', 'feature', false, 60),
	('student.create', 'students', 'Créer un élève à la main', 'إضافة تلميذ يدويا', 'Create a student', 'feature', true, 70),
	('student.import_excel', 'students', 'Importer des élèves depuis Excel', 'استيراد التلاميذ من Excel', 'Import students from Excel', 'feature', true, 80),
	('student.export_excel', 'students', 'Exporter les élèves vers Excel', 'تصدير التلاميذ إلى Excel', 'Export students to Excel', 'feature', false, 90),
	('student.edit', 'students', 'Modifier une fiche élève', 'تعديل بطاقة تلميذ', 'Edit a student', 'feature', true, 100),
	('student.delete', 'students', 'Supprimer un élève', 'حذف تلميذ', 'Delete a student', 'feature', true, 110),
	('student.reset_password', 'students', 'Réinitialiser le mot de passe d''un élève', 'إعادة تعيين كلمة مرور تلميذ', 'Reset a student''s password', 'feature', true, 120),
	('student.activity_view', 'studentActivities', 'Suivre les activités et connexions', 'تتبع الأنشطة والاتصالات', 'Track activity and sessions', 'feature', false, 130),
	('course.view', 'courses', 'Voir les cours', 'عرض الدروس', 'View courses', 'feature', false, 140),
	('course.edit', 'courses', 'Créer / modifier un cours', 'إنشاء / تعديل درس', 'Create / edit a course', 'feature', true, 150),
	('course.upload_pdf', 'courses', 'Joindre des documents (PDF…)', 'إرفاق وثائق (PDF…)', 'Attach documents (PDF…)', 'feature', true, 160),
	('course.upload_image', 'courses', 'Joindre des images', 'إرفاق صور', 'Attach images', 'feature', true, 170),
	('course.upload_video', 'courses', 'Joindre des vidéos', 'إرفاق فيديوهات', 'Attach videos', 'feature', true, 180),
	('course.delete', 'courses', 'Supprimer un cours', 'حذف درس', 'Delete a course', 'feature', true, 190),
	('exercise.edit', 'exercises', 'Créer / modifier un exercice', 'إنشاء / تعديل تمرين', 'Create / edit an exercise', 'feature', true, 200),
	('exercise.publish', 'exercises', 'Publier un exercice aux élèves', 'نشر تمرين للتلاميذ', 'Publish an exercise', 'feature', true, 210),
	('quiz.edit', 'exams', 'Créer / modifier un quiz', 'إنشاء / تعديل اختبار', 'Create / edit a quiz', 'feature', true, 220),
	('exam.edit', 'exams', 'Créer / modifier un examen', 'إنشاء / تعديل امتحان', 'Create / edit an exam', 'feature', true, 230),
	('quiz.math_editor', 'exams', 'Éditeur de formules mathématiques', 'محرر الصيغ الرياضية', 'Math formula editor', 'feature', true, 240),
	('quiz.anti_cheat', 'exams', 'Anti-triche (plein écran, détection)', 'مكافحة الغش', 'Anti-cheat', 'feature', true, 250),
	('quiz.publish', 'exams', 'Publier / programmer un quiz', 'نشر / برمجة اختبار', 'Publish / schedule a quiz', 'feature', true, 260),
	('quiz.results_view', 'exams', 'Voir les résultats détaillés', 'عرض النتائج المفصلة', 'View detailed results', 'feature', false, 270),
	('quiz.results_export', 'exams', 'Exporter les résultats', 'تصدير النتائج', 'Export results', 'feature', false, 280),
	('quiz.bank', 'questionBank', 'Banque de questions', 'بنك الأسئلة', 'Question bank', 'feature', true, 280),
	('notify.send', 'notifications', 'Envoyer des notifications aux élèves', 'إرسال إشعارات للتلاميذ', 'Send notifications', 'feature', true, 360),
	('exercise.review', 'exercises', 'Recevoir et corriger les copies d''exercices', 'استلام وتصحيح أوراق التمارين', 'Receive and grade exercise submissions', 'feature', true, 215),
	('quiz.grade', 'exams', 'Corriger les réponses rédigées', 'تصحيح الإجابات المكتوبة', 'Grade written answers', 'feature', true, 275),
	('attendance.manage', 'attendance', 'Faire l''appel (présences)', 'تسجيل الحضور والغياب', 'Take attendance', 'feature', true, 125),
	('student.groups', 'followUp', 'Groupes de besoin', 'مجموعات الحاجة', 'Need-based groups', 'feature', true, 135),
	('student.appreciations', 'followUp', 'Appréciations des bulletins', 'ملاحظات النشرات', 'Report card comments', 'feature', true, 375),
	('reports.parent_report', 'followUp', 'Bilan par élève pour les parents', 'حصيلة التلميذ للآباء', 'Student report for parents', 'feature', false, 385),
	('quiz.remediation', 'exams', 'Quiz de remédiation en un clic', 'اختبار الدعم بنقرة واحدة', 'One-click remediation quiz', 'feature', true, 285),
	('quiz.live', 'exams', 'Quiz en direct en classe', 'اختبار مباشر في القسم', 'Live in-class quiz', 'feature', true, 290),
	('gradebook.manage', 'gradebook', 'Carnet de notes et export Massar', 'دفتر النقط والتصدير إلى مسار', 'Gradebook and Massar export', 'feature', true, 365),
	('lesson_log.manage', 'lessonLog', 'Cahier de textes', 'دفتر النصوص', 'Lesson log', 'feature', true, 160),
	('ai.quiz_generator', 'exams', 'Générer un quiz avec l''IA à partir d''un cours', 'توليد اختبار بالذكاء الاصطناعي من درس', 'Generate a quiz from a course with AI', 'feature', true, 295),
	('ai.lesson_plan', 'lessonPlans', 'Fiche pédagogique avec l''IA', 'جذاذة بالذكاء الاصطناعي', 'AI lesson plan', 'feature', true, 165),
	('ai.omr', 'exams', 'Corriger des QCM papier par photo', 'تصحيح أوراق الاختيار من متعدد بالصور', 'Grade paper multiple-choice sheets from photos', 'feature', true, 296),
	('class.calendar', 'calendar', 'Calendrier des échéances (exercices, quiz, examens)', 'يومية الآجال (تمارين، اختبارات، امتحانات)', 'Due-date calendar (exercises, quizzes, exams)', 'feature', false, 55),
	('pdf.use', 'pdfEditor', 'Ouvrir l''éditeur PDF (lire, télécharger, mode tableau)', 'فتح محرر PDF (قراءة، تحميل، وضع السبورة)', 'Open the PDF editor (read, download, board mode)', 'feature', false, 390),
	('pdf.annotate', 'pdfEditor', 'Annoter un PDF (surligner, dessiner, notes)', 'التعليق على PDF (تظليل، رسم، ملاحظات)', 'Annotate a PDF (highlight, draw, notes)', 'feature', true, 391),
	('pdf.edit', 'pdfEditor', 'Modifier le texte, insérer images et signatures, formulaires', 'تعديل النص وإدراج الصور والتوقيعات والنماذج', 'Edit text, insert images and signatures, forms', 'feature', true, 392),
	('pdf.layout', 'pdfEditor', 'Filigrane, en-tête / pied de page et numéros de page', 'العلامة المائية والرأس والتذييل وترقيم الصفحات', 'Watermark, header / footer and page numbers', 'feature', true, 393),
	('pdf.watermark_remove', 'pdfEditor', 'Supprimer un filigrane ou des éléments répétés', 'حذف علامة مائية أو عناصر مكررة', 'Remove a watermark or repeated elements', 'feature', true, 394),
	('pdf.organize', 'pdfEditor', 'Organiser les pages (insérer, fusionner, scinder, pivoter)', 'تنظيم الصفحات (إدراج، دمج، تقسيم، تدوير)', 'Organize pages (insert, merge, split, rotate)', 'feature', true, 395),
	('pdf.protect', 'pdfEditor', 'Masquer des informations (caviardage)', 'إخفاء المعلومات', 'Redact information', 'feature', true, 396),
	('parents.links', 'parents', 'Liens parents (bulletin en lecture seule)', 'روابط الآباء (كشف للاطلاع فقط)', 'Parent links (read-only report)', 'feature', true, 600),
	('library.import', 'library', 'Importer depuis la bibliothèque partagée', 'الاستيراد من المكتبة المشتركة', 'Import from the shared library', 'feature', true, 610),
	('library.publish', 'library', 'Publier dans la bibliothèque partagée', 'النشر في المكتبة المشتركة', 'Publish to the shared library', 'feature', true, 611),
	('admin.support.manage', 'admin', 'Répondre aux tickets de support', 'الرد على تذاكر الدعم', 'Answer support tickets', 'admin', true, 980),
	('admin.library.manage', 'admin', 'Valider la bibliothèque partagée', 'المصادقة على المكتبة المشتركة', 'Review the shared library', 'admin', true, 981),
	('class.duplicate', 'classManagement', 'Dupliquer une classe (nouvelle année)', 'نسخ قسم (سنة جديدة)', 'Duplicate a class (new year)', 'feature', true, 16),
	('class.archive', 'classManagement', 'Archiver / désarchiver une classe', 'أرشفة / إلغاء أرشفة قسم', 'Archive / unarchive a class', 'feature', true, 17),
	('dashboard.today', 'studentActivities', 'Carte « À faire aujourd''hui » et alertes élèves', 'بطاقة « مهام اليوم » وتنبيهات التلاميذ', '“To do today” card and student alerts', 'feature', false, 205),
	('student.notes', 'students', 'Notes privées sur un élève', 'ملاحظات خاصة عن تلميذ', 'Private notes on a student', 'feature', true, 118),
	('student.print_cards', 'students', 'Imprimer les cartes d''identifiants', 'طباعة بطاقات الولوج', 'Print login cards', 'feature', false, 119),
	('course.schedule', 'courses', 'Programmer la publication et réordonner les chapitres', 'برمجة النشر وإعادة ترتيب الفصول', 'Schedule publishing and reorder chapters', 'feature', true, 336),
	('exercise.annotate', 'exercises', 'Annoter les copies et grilles de correction', 'التعليق على الأوراق وشبكات التصحيح', 'Annotate papers and grading rubrics', 'feature', true, 413),
	('diagnostic.compare', 'diagnostic', 'Comparer deux évaluations diagnostiques', 'مقارنة تقويمين تشخيصيين', 'Compare two diagnostic assessments', 'feature', false, 539),
	('parents.messages', 'parents', 'Recevoir les messages des parents', 'استقبال رسائل الآباء', 'Receive messages from parents', 'feature', true, 601),
	('support.tickets', 'support', 'Contacter le support (tickets)', 'التواصل مع الدعم (تذاكر)', 'Contact support (tickets)', 'feature', true, 620),
	('support.attachments', 'support', 'Joindre des fichiers au support (photos, vidéos, documents, vocal, position)', 'إرفاق ملفات للدعم (صور، فيديو، وثائق، صوت، موقع)', 'Attach files to support (photos, videos, documents, voice, location)', 'feature', true, 621),
	('student.progress', 'progress', 'Page « Ma progression » pour mes élèves', 'صفحة « تقدمي » لتلاميذي', '“My progress” page for my students', 'feature', false, 630),
	('student.badges', 'progress', 'Badges et séries pour mes élèves', 'الشارات والسلاسل لتلاميذي', 'Badges and streaks for my students', 'feature', false, 631),
	('student.remediation_ai', 'progress', 'Exercices de remédiation IA pour mes élèves', 'تمارين الدعم بالذكاء الاصطناعي لتلاميذي', 'AI remediation exercises for my students', 'feature', true, 632),
	('student.reminders', 'progress', 'Rappels automatiques de devoirs à mes élèves', 'تذكيرات تلقائية بالواجبات لتلاميذي', 'Automatic homework reminders to my students', 'feature', true, 633),
	('admin.support.macros', 'admin', 'Gérer les réponses types du support', 'تدبير الردود الجاهزة للدعم', 'Manage support canned replies', 'admin', true, 982),
	('admin.support.assign', 'admin', 'Assigner les tickets et changer leur priorité', 'إسناد التذاكر وتغيير أولويتها', 'Assign tickets and change priority', 'admin', true, 983),
	('lab3d.use', 'lab3d', 'Créer et partager des scènes 3D', 'إنشاء ومشاركة مشاهد ثلاثية الأبعاد', 'Create and share 3D scenes', 'feature', true, 700),
	('lab3d.ar', 'lab3d', 'Réalité augmentée (AR) pour mes élèves', 'الواقع المعزز لتلاميذي', 'Augmented reality (AR) for my students', 'feature', false, 701),
	('lab3d.vr', 'lab3d', 'Réalité virtuelle (VR) pour mes élèves', 'الواقع الافتراضي لتلاميذي', 'Virtual reality (VR) for my students', 'feature', false, 702),
	('lab3d.measure', 'lab3d', 'Outils de mesure AR (mètre, clinomètre)', 'أدوات القياس بالواقع المعزز', 'AR measuring tools (tape, clinometer)', 'feature', false, 703),
	('chat.students', 'chat', 'Messagerie avec mes élèves (texte, photos, vidéos, documents, vocal)', 'المراسلة مع تلاميذي (نص، صور، فيديو، وثائق، صوت)', 'Messaging with my students (text, photos, videos, documents, voice)', 'feature', true, 640),
	('chat.calls', 'chat', 'Appels vocaux avec mes élèves', 'المكالمات الصوتية مع تلاميذي', 'Voice calls with my students', 'feature', true, 641),
	('meet.host', 'meet', 'Réunions vidéo dans mes classes (visio, partage d''écran, chat)', 'اجتماعات الفيديو في أقسامي (فيديو، مشاركة الشاشة، دردشة)', 'Video meetings in my classes (video, screen sharing, chat)', 'feature', true, 660),
	('homework.manage', 'homework', 'Déposer des devoirs maison et des exemples d''examens corrigés', 'وضع فروض منزلية ونماذج امتحانات مصححة', 'Upload homework and corrected sample exams', 'feature', true, 476),
	('ai.exam_generator', 'exams', 'Créer un exam avec l''IA (cours, exercices, difficulté, corrigé)', 'إنشاء امتحان بالذكاء الاصطناعي (الدروس، التمارين، الصعوبة، التصحيح)', 'Create an exam with AI (lessons, exercises, difficulty, solutions)', 'feature', true, 296),
	('ai.exam_report', 'gradebook', 'Rapport d''un devoir sur papier avec l''IA', 'تقرير الفرض الورقي بالذكاء الاصطناعي', 'Paper exam report with AI', 'feature', true, 366),
	('admin.establishments.manage', 'admin', 'Gérer les établissements', 'تدبير المؤسسات', 'Manage establishments', 'admin', true, 445);

-- Data for Name: plan_modules; Type: TABLE DATA; Schema: public; Owner: -

INSERT INTO public.plan_modules VALUES
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'account', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'account', '2026-12-28 16:40:06.473457+00'),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'account', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'account', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'attendance', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'attendance', '2026-12-28 16:40:06.473457+00'),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'attendance', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'attendance', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'calendar', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'calendar', '2026-12-28 16:40:06.473457+00'),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'calendar', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'calendar', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'classManagement', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'classManagement', '2026-12-28 16:40:06.473457+00'),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'classManagement', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'classManagement', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'courses', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'courses', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'courses', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'diagnostic', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'diagnostic', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'diagnostic', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'exams', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'exams', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'exams', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'exercises', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'exercises', '2026-12-28 16:40:06.473457+00'),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'exercises', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'exercises', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'followUp', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'followUp', '2026-12-28 16:40:06.473457+00'),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'followUp', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'followUp', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'gradebook', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'gradebook', '2026-12-28 16:40:06.473457+00'),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'gradebook', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'gradebook', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'lessonLog', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'lessonLog', '2026-12-28 16:40:06.473457+00'),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'lessonLog', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'lessonLog', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'lessonPlans', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'lessonPlans', '2026-12-28 16:40:06.473457+00'),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'lessonPlans', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'lessonPlans', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'notifications', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'notifications', '2026-12-28 16:40:06.473457+00'),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'notifications', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'notifications', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'pdfEditor', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'pdfEditor', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'pdfEditor', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'questionBank', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'questionBank', '2026-12-28 16:40:06.473457+00'),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'questionBank', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'questionBank', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'reports', '2026-12-28 16:40:06.473457+00'),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'reports', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'reports', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'studentActivities', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'studentActivities', '2026-12-28 16:40:06.473457+00'),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'students', '2026-12-28 16:40:06.473457+00'),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'students', '2026-12-28 16:40:06.473457+00');

-- Data for Name: plan_permissions; Type: TABLE DATA; Schema: public; Owner: -

INSERT INTO public.plan_permissions VALUES
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'class.view', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'class.create', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'class.edit', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'class.clear', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'class.delete', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.view', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.create', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.import_excel', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.export_excel', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.edit', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.delete', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.reset_password', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.activity_view', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'course.view', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'course.edit', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'course.upload_pdf', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'course.upload_image', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'course.upload_video', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'course.delete', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'exercise.edit', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'exercise.publish', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'quiz.edit', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'exam.edit', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'quiz.math_editor', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'quiz.anti_cheat', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'quiz.publish', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'quiz.results_view', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'quiz.results_export', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'diagnostic.use', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'diagnostic.template1', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'diagnostic.template2', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'diagnostic.charts', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'diagnostic.export_pdf', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'reports.view', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'reports.export', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'notify.send', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'profile.edit', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'settings.edit', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'classes.max', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'students.max', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'storage.max_mb', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'video.max_mb', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'quiz.max_per_month', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'class.view', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'class.create', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'class.edit', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'class.clear', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'class.delete', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.view', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.create', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.export_excel', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.edit', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.delete', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.reset_password', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'course.view', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'course.edit', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'course.upload_pdf', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'course.upload_image', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'course.upload_video', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'course.delete', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'exercise.edit', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'exercise.publish', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'quiz.edit', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'exam.edit', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'quiz.math_editor', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'quiz.anti_cheat', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'quiz.publish', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'quiz.results_view', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'quiz.results_export', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'diagnostic.use', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'diagnostic.template1', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'diagnostic.template2', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'diagnostic.charts', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'diagnostic.export_pdf', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'reports.view', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'reports.export', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'notify.send', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'profile.edit', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'settings.edit', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'classes.max', 2),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'students.max', 60),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'storage.max_mb', 500),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'video.max_mb', 100),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'quiz.max_per_month', 10),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'class.view', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'class.create', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'class.edit', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'class.clear', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'class.delete', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.view', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.create', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.export_excel', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.edit', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.delete', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.reset_password', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'course.view', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'course.edit', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'course.upload_pdf', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'course.upload_image', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'course.delete', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'exercise.edit', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'exercise.publish', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'quiz.edit', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'quiz.math_editor', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'quiz.publish', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'quiz.results_view', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'diagnostic.use', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'diagnostic.template1', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'diagnostic.export_pdf', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'reports.view', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'notify.send', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'profile.edit', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'settings.edit', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'classes.max', 6),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'students.max', 250),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'storage.max_mb', 2000),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'quiz.max_per_month', 60),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'video.max_mb', 0),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'class.view', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'class.create', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'class.edit', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'class.clear', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'class.delete', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.view', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.create', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.import_excel', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.export_excel', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.edit', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.delete', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.reset_password', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.activity_view', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'course.view', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'course.edit', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'course.upload_pdf', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'course.upload_image', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'course.upload_video', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'course.delete', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'exercise.edit', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'exercise.publish', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'quiz.edit', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'exam.edit', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'quiz.math_editor', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'quiz.anti_cheat', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'quiz.publish', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'quiz.results_view', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'quiz.results_export', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'diagnostic.use', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'diagnostic.template1', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'diagnostic.template2', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'diagnostic.charts', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'diagnostic.export_pdf', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'reports.view', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'reports.export', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'notify.send', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'profile.edit', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'settings.edit', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'classes.max', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'students.max', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'storage.max_mb', 10000),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'video.max_mb', 500),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'quiz.max_per_month', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'quiz.grade', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'quiz.grade', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'quiz.grade', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'quiz.grade', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'exercise.review', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'exercise.review', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'exercise.review', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'exercise.review', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'attendance.manage', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'reports.parent_report', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.appreciations', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.groups', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'attendance.manage', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'reports.parent_report', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.appreciations', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.groups', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'attendance.manage', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'reports.parent_report', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.appreciations', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.groups', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'attendance.manage', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'reports.parent_report', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.appreciations', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.groups', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'lesson_log.manage', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'quiz.live', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'quiz.remediation', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'quiz.bank', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'gradebook.manage', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'lesson_log.manage', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'quiz.live', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'quiz.remediation', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'quiz.bank', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'gradebook.manage', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'lesson_log.manage', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'quiz.live', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'quiz.remediation', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'quiz.bank', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'gradebook.manage', NULL);
INSERT INTO public.plan_permissions VALUES
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'lesson_log.manage', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'quiz.live', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'quiz.remediation', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'quiz.bank', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'gradebook.manage', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'ai.lesson_plan', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'ai.quiz_generator', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'ai.omr', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'ai.lesson_plan', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'ai.quiz_generator', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'ai.omr', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'ai.lesson_plan', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'ai.quiz_generator', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'ai.omr', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'ai.lesson_plan', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'ai.quiz_generator', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'ai.omr', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'diagnostic.template3', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'diagnostic.template4', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'ai.diagnostic', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'diagnostic.template3', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'diagnostic.template4', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'diagnostic.template3', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'ai.diagnostic', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'diagnostic.template4', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'ai.diagnostic', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'class.calendar', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'class.calendar', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'class.calendar', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'class.calendar', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'pdf.use', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'pdf.annotate', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'pdf.organize', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'pdf.use', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'pdf.annotate', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'pdf.organize', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'pdf.use', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'pdf.annotate', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'pdf.organize', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'pdf.use', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'pdf.annotate', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'pdf.organize', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'pdf.edit', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'pdf.edit', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'pdf.edit', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'pdf.layout', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'pdf.layout', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'pdf.layout', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'pdf.watermark_remove', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'pdf.watermark_remove', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'pdf.watermark_remove', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'pdf.protect', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'pdf.protect', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'pdf.protect', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'class.duplicate', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'class.duplicate', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'class.duplicate', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'class.duplicate', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'parents.links', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'library.import', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'library.publish', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'parents.links', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'library.import', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'library.publish', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'parents.links', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'library.import', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'library.publish', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'parents.links', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'library.import', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'library.publish', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'class.archive', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'class.archive', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'class.archive', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'class.archive', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'dashboard.today', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'dashboard.today', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.notes', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.notes', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.print_cards', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.print_cards', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'course.schedule', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'course.schedule', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'course.schedule', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'exercise.annotate', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'exercise.annotate', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'exercise.annotate', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'exercise.annotate', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'diagnostic.compare', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'diagnostic.compare', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'diagnostic.compare', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'parents.messages', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'support.tickets', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'support.attachments', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.progress', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.badges', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.remediation_ai', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'student.reminders', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'dashboard.today', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.notes', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.print_cards', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'parents.messages', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'support.tickets', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'support.attachments', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.progress', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.badges', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.remediation_ai', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'student.reminders', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'dashboard.today', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.notes', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.print_cards', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'course.schedule', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'diagnostic.compare', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'parents.messages', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'support.tickets', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'support.attachments', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.progress', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.badges', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.remediation_ai', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'student.reminders', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'parents.messages', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'support.tickets', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'support.attachments', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.progress', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.badges', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.remediation_ai', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'student.reminders', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'lab3d.use', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'lab3d.ar', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'lab3d.vr', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'lab3d.measure', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'lab3d.use', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'lab3d.ar', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'lab3d.vr', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'lab3d.measure', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'lab3d.use', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'lab3d.ar', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'lab3d.vr', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'lab3d.measure', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'lab3d.use', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'lab3d.ar', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'lab3d.vr', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'lab3d.measure', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'chat.students', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'chat.calls', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'chat.students', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'chat.calls', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'chat.students', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'chat.calls', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'chat.students', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'chat.calls', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'meet.host', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'meet.host', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'meet.host', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'meet.host', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'homework.manage', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'homework.manage', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'homework.manage', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'homework.manage', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'ai.exam_generator', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'ai.exam_generator', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'ai.exam_generator', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'ai.exam_generator', NULL),
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'ai.exam_report', NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'ai.exam_report', NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'ai.exam_report', NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'ai.exam_report', NULL);

-- Data for Name: plans; Type: TABLE DATA; Schema: public; Owner: -

INSERT INTO public.plans VALUES
	('8e7b15fc-1f15-42a6-836b-fe6d7a4525d2', 'Fondateur', 'Comptes créés avant la mise en place des abonnements : toutes les fonctions, sans limite.', 0.00, 'unlimited', NULL, 0, 0, false, false, 'amber', 0, '2026-12-28 16:40:05.915257+00', '2026-12-28 16:40:05.915257+00', true, NULL, NULL),
	('7aafc832-7b2c-42ce-875f-d7ad3e7970e9', 'Essai', 'Découverte de toutes les fonctions avec des limites réduites.', 0.00, 'custom', 14, 14, 0, true, true, 'slate', 1, '2026-12-28 16:40:05.915257+00', '2026-12-28 16:40:05.915257+00', true, NULL, NULL),
	('f36e5a1a-73b7-43e6-88c9-e85d18d9864c', 'Essentiel', 'L''essentiel pour gérer ses classes, ses cours et ses quiz.', 0.00, 'school_year', 300, 0, 7, true, false, 'indigo', 2, '2026-12-28 16:40:05.915257+00', '2026-12-28 16:40:05.915257+00', true, NULL, NULL),
	('4afb39a9-b7d4-4538-9744-25a13138c1ac', 'Pro', 'Toutes les fonctions : examens, anti-triche, vidéos, rapports avancés.', 0.00, 'school_year', 300, 0, 7, true, false, 'violet', 3, '2026-12-28 16:40:05.915257+00', '2026-12-28 16:40:05.915257+00', true, NULL, NULL);

-- Data for Name: support_macros; Type: TABLE DATA; Schema: public; Owner: -

INSERT INTO public.support_macros VALUES
	('9a06fde3-45d1-403c-8405-7a19fe2f064e', 'Bonjour', 'Bonjour {nom},

Merci pour votre message. ', NULL, '2026-12-28 16:40:06.623573+00'),
	('22a06e94-3748-462e-98bd-a9373d5033c5', 'Paiement reçu', 'Bonjour {nom},

Nous avons bien reçu votre paiement. Votre abonnement est activé.

Bonne journée.', NULL, '2026-12-28 16:40:06.623573+00'),
	('4cb40722-742e-45cd-8d0e-d6c325378b75', 'Besoin d''une capture', 'Bonjour {nom},

Pouvez-vous nous envoyer une capture d''écran du problème, et nous dire sur quelle page il apparaît ?', NULL, '2026-12-28 16:40:06.623573+00'),
	('73403c2a-f75b-45dc-8b8a-df7a2c408fe6', 'Résolu', 'Bonjour {nom},

Le problème est corrigé. N''hésitez pas à rouvrir ce ticket si besoin.

Bonne journée.', NULL, '2026-12-28 16:40:06.623573+00');

-- Name: app_settings_history_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -

SELECT pg_catalog.setval('public.app_settings_history_id_seq', 1, false);

-- Name: audit_log_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -

SELECT pg_catalog.setval('public.audit_log_id_seq', 370, true);

-- Name: establishment_log_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -

SELECT pg_catalog.setval('public.establishment_log_id_seq', 1, false);

-- Name: payment_receipt_seq; Type: SEQUENCE SET; Schema: public; Owner: -

SELECT pg_catalog.setval('public.payment_receipt_seq', 1, false);

-- Name: support_tickets_number_seq; Type: SEQUENCE SET; Schema: public; Owner: -

SELECT pg_catalog.setval('public.support_tickets_number_seq', 1, false);

-- Name: ai_exam_jobs ai_exam_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_exam_jobs
    ADD CONSTRAINT ai_exam_jobs_pkey PRIMARY KEY (id);

-- Name: ai_jobs ai_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_jobs
    ADD CONSTRAINT ai_jobs_pkey PRIMARY KEY (id);

-- Name: ai_usage ai_usage_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_usage
    ADD CONSTRAINT ai_usage_pkey PRIMARY KEY (id);

-- Name: announcement_dismissals announcement_dismissals_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.announcement_dismissals
    ADD CONSTRAINT announcement_dismissals_pkey PRIMARY KEY (announcement_id, user_id);

-- Name: announcements announcements_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.announcements
    ADD CONSTRAINT announcements_pkey PRIMARY KEY (id);

-- Name: app_settings_history app_settings_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.app_settings_history
    ADD CONSTRAINT app_settings_history_pkey PRIMARY KEY (id);

-- Name: app_settings app_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.app_settings
    ADD CONSTRAINT app_settings_pkey PRIMARY KEY (id);

-- Name: applied_migrations applied_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.applied_migrations
    ADD CONSTRAINT applied_migrations_pkey PRIMARY KEY (name);

-- Name: attendance attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_pkey PRIMARY KEY (id);

-- Name: attendance attendance_room_id_student_id_session_date_slot_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_room_id_student_id_session_date_slot_key UNIQUE (room_id, student_id, session_date, slot);

-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);

-- Name: chat_calls chat_calls_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_calls
    ADD CONSTRAINT chat_calls_pkey PRIMARY KEY (id);

-- Name: chat_conversations chat_conversations_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT chat_conversations_pkey PRIMARY KEY (id);

-- Name: chat_conversations chat_conversations_teacher_id_student_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT chat_conversations_teacher_id_student_id_key UNIQUE (teacher_id, student_id);

-- Name: chat_messages chat_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_pkey PRIMARY KEY (id);

-- Name: chat_reactions chat_reactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_reactions
    ADD CONSTRAINT chat_reactions_pkey PRIMARY KEY (message_id, user_id);

-- Name: chat_settings chat_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_settings
    ADD CONSTRAINT chat_settings_pkey PRIMARY KEY (user_id);

-- Name: class_document_files class_document_files_file_path_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.class_document_files
    ADD CONSTRAINT class_document_files_file_path_key UNIQUE (file_path);

-- Name: class_document_files class_document_files_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.class_document_files
    ADD CONSTRAINT class_document_files_pkey PRIMARY KEY (id);

-- Name: class_documents class_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.class_documents
    ADD CONSTRAINT class_documents_pkey PRIMARY KEY (id);

-- Name: class_whiteboards class_whiteboards_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.class_whiteboards
    ADD CONSTRAINT class_whiteboards_pkey PRIMARY KEY (id);

-- Name: course_materials course_materials_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.course_materials
    ADD CONSTRAINT course_materials_pkey PRIMARY KEY (id);

-- Name: course_progress course_progress_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.course_progress
    ADD CONSTRAINT course_progress_pkey PRIMARY KEY (student_id, course_id);

-- Name: courses courses_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.courses
    ADD CONSTRAINT courses_pkey PRIMARY KEY (id);

-- Name: enrollments enrollments_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.enrollments
    ADD CONSTRAINT enrollments_pkey PRIMARY KEY (id);

-- Name: enrollments enrollments_student_id_course_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.enrollments
    ADD CONSTRAINT enrollments_student_id_course_id_key UNIQUE (student_id, course_id);

-- Name: establishment_announcements establishment_announcements_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_announcements
    ADD CONSTRAINT establishment_announcements_pkey PRIMARY KEY (id);

-- Name: establishment_classes establishment_classes_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_classes
    ADD CONSTRAINT establishment_classes_pkey PRIMARY KEY (id);

-- Name: establishment_log establishment_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_log
    ADD CONSTRAINT establishment_log_pkey PRIMARY KEY (id);

-- Name: establishment_members establishment_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_members
    ADD CONSTRAINT establishment_members_pkey PRIMARY KEY (user_id);

-- Name: establishment_students establishment_students_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_students
    ADD CONSTRAINT establishment_students_pkey PRIMARY KEY (student_id);

-- Name: establishment_timetable establishment_timetable_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_timetable
    ADD CONSTRAINT establishment_timetable_pkey PRIMARY KEY (id);

-- Name: establishments establishments_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishments
    ADD CONSTRAINT establishments_pkey PRIMARY KEY (id);

-- Name: exams exams_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.exams
    ADD CONSTRAINT exams_pkey PRIMARY KEY (id);

-- Name: exercise_materials exercise_materials_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.exercise_materials
    ADD CONSTRAINT exercise_materials_pkey PRIMARY KEY (id);

-- Name: exercise_submissions exercise_submissions_exercise_id_student_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.exercise_submissions
    ADD CONSTRAINT exercise_submissions_exercise_id_student_id_key UNIQUE (exercise_id, student_id);

-- Name: exercise_submissions exercise_submissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.exercise_submissions
    ADD CONSTRAINT exercise_submissions_pkey PRIMARY KEY (id);

-- Name: exercises exercises_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_pkey PRIMARY KEY (id);

-- Name: gradebook_columns gradebook_columns_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.gradebook_columns
    ADD CONSTRAINT gradebook_columns_pkey PRIMARY KEY (id);

-- Name: gradebook_marks gradebook_marks_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.gradebook_marks
    ADD CONSTRAINT gradebook_marks_pkey PRIMARY KEY (column_id, student_id);

-- Name: lab3d_scenes lab3d_scenes_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.lab3d_scenes
    ADD CONSTRAINT lab3d_scenes_pkey PRIMARY KEY (id);

-- Name: lesson_log lesson_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.lesson_log
    ADD CONSTRAINT lesson_log_pkey PRIMARY KEY (id);

-- Name: lesson_plans lesson_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.lesson_plans
    ADD CONSTRAINT lesson_plans_pkey PRIMARY KEY (id);

-- Name: library_items library_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.library_items
    ADD CONSTRAINT library_items_pkey PRIMARY KEY (id);

-- Name: live_answers live_answers_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.live_answers
    ADD CONSTRAINT live_answers_pkey PRIMARY KEY (session_id, question_id, student_id);

-- Name: live_sessions live_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.live_sessions
    ADD CONSTRAINT live_sessions_pkey PRIMARY KEY (id);

-- Name: meeting_attendance meeting_attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.meeting_attendance
    ADD CONSTRAINT meeting_attendance_pkey PRIMARY KEY (id);

-- Name: meeting_messages meeting_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.meeting_messages
    ADD CONSTRAINT meeting_messages_pkey PRIMARY KEY (id);

-- Name: meetings meetings_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_pkey PRIMARY KEY (id);

-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

-- Name: paper_exam_marks paper_exam_marks_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.paper_exam_marks
    ADD CONSTRAINT paper_exam_marks_pkey PRIMARY KEY (exam_id, student_id);

-- Name: paper_exams paper_exams_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.paper_exams
    ADD CONSTRAINT paper_exams_pkey PRIMARY KEY (id);

-- Name: parent_links parent_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.parent_links
    ADD CONSTRAINT parent_links_pkey PRIMARY KEY (token);

-- Name: parent_messages parent_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.parent_messages
    ADD CONSTRAINT parent_messages_pkey PRIMARY KEY (id);

-- Name: password_reset_requests password_reset_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.password_reset_requests
    ADD CONSTRAINT password_reset_requests_pkey PRIMARY KEY (id);

-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);

-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (key);

-- Name: plan_modules plan_modules_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.plan_modules
    ADD CONSTRAINT plan_modules_pkey PRIMARY KEY (plan_id, module);

-- Name: plan_permissions plan_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.plan_permissions
    ADD CONSTRAINT plan_permissions_pkey PRIMARY KEY (plan_id, permission_key);

-- Name: plans plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.plans
    ADD CONSTRAINT plans_pkey PRIMARY KEY (id);

-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);

-- Name: profiles profiles_username_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_username_key UNIQUE (username);

-- Name: promo_codes promo_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.promo_codes
    ADD CONSTRAINT promo_codes_pkey PRIMARY KEY (code);

-- Name: question_bank question_bank_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.question_bank
    ADD CONSTRAINT question_bank_pkey PRIMARY KEY (id);

-- Name: quiz_answers quiz_answers_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.quiz_answers
    ADD CONSTRAINT quiz_answers_pkey PRIMARY KEY (id);

-- Name: quiz_options quiz_options_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.quiz_options
    ADD CONSTRAINT quiz_options_pkey PRIMARY KEY (id);

-- Name: quiz_questions quiz_questions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.quiz_questions
    ADD CONSTRAINT quiz_questions_pkey PRIMARY KEY (id);

-- Name: quiz_submissions quiz_submissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.quiz_submissions
    ADD CONSTRAINT quiz_submissions_pkey PRIMARY KEY (id);

-- Name: renewal_reminders renewal_reminders_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.renewal_reminders
    ADD CONSTRAINT renewal_reminders_pkey PRIMARY KEY (subscription_id, kind);

-- Name: rooms rooms_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_pkey PRIMARY KEY (id);

-- Name: student_activities student_activities_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_activities
    ADD CONSTRAINT student_activities_pkey PRIMARY KEY (id);

-- Name: student_appreciations student_appreciations_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_appreciations
    ADD CONSTRAINT student_appreciations_pkey PRIMARY KEY (room_id, student_id, term);

-- Name: student_need_groups student_need_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_need_groups
    ADD CONSTRAINT student_need_groups_pkey PRIMARY KEY (room_id, student_id);

-- Name: student_notes student_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_notes
    ADD CONSTRAINT student_notes_pkey PRIMARY KEY (id);

-- Name: student_reminders student_reminders_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_reminders
    ADD CONSTRAINT student_reminders_pkey PRIMARY KEY (student_id, kind, ref_id);

-- Name: student_sessions student_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_sessions
    ADD CONSTRAINT student_sessions_pkey PRIMARY KEY (id);

-- Name: student_transfers student_transfers_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_pkey PRIMARY KEY (id);

-- Name: subscription_requests subscription_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.subscription_requests
    ADD CONSTRAINT subscription_requests_pkey PRIMARY KEY (id);

-- Name: subscriptions subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_pkey PRIMARY KEY (id);

-- Name: support_macros support_macros_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.support_macros
    ADD CONSTRAINT support_macros_pkey PRIMARY KEY (id);

-- Name: support_messages support_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.support_messages
    ADD CONSTRAINT support_messages_pkey PRIMARY KEY (id);

-- Name: support_tickets support_tickets_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.support_tickets
    ADD CONSTRAINT support_tickets_pkey PRIMARY KEY (id);

-- Name: teacher_accounts teacher_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.teacher_accounts
    ADD CONSTRAINT teacher_accounts_pkey PRIMARY KEY (user_id);

-- Name: teacher_chapter_order teacher_chapter_order_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.teacher_chapter_order
    ADD CONSTRAINT teacher_chapter_order_pkey PRIMARY KEY (user_id, level, subject);

-- Name: teacher_notes teacher_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.teacher_notes
    ADD CONSTRAINT teacher_notes_pkey PRIMARY KEY (id);

-- Name: teacher_permission_overrides teacher_permission_overrides_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.teacher_permission_overrides
    ADD CONSTRAINT teacher_permission_overrides_pkey PRIMARY KEY (teacher_id, permission_key);

-- Name: user_prefs user_prefs_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.user_prefs
    ADD CONSTRAINT user_prefs_pkey PRIMARY KEY (user_id);

-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (user_id);

-- Name: announcement_dismissals_user_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX announcement_dismissals_user_id_fk_idx ON public.announcement_dismissals USING btree (user_id);

-- Name: announcements_active_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX announcements_active_idx ON public.announcements USING btree (starts_at DESC) WHERE is_active;

-- Name: announcements_plan_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX announcements_plan_id_fk_idx ON public.announcements USING btree (plan_id);

-- Name: app_settings_updated_by_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX app_settings_updated_by_fk_idx ON public.app_settings USING btree (updated_by);

-- Name: audit_log_created_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX audit_log_created_idx ON public.audit_log USING btree (created_at DESC);

-- Name: audit_log_teacher_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX audit_log_teacher_idx ON public.audit_log USING btree (teacher_id, created_at DESC);

-- Name: chat_messages_reply_to_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX chat_messages_reply_to_fk_idx ON public.chat_messages USING btree (reply_to);

-- Name: class_document_files_doc_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX class_document_files_doc_idx ON public.class_document_files USING btree (document_id, role, "position");

-- Name: class_documents_kind_created_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX class_documents_kind_created_idx ON public.class_documents USING btree (kind, created_at DESC);

-- Name: class_documents_owner_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX class_documents_owner_idx ON public.class_documents USING btree (owner_id);

-- Name: class_documents_room_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX class_documents_room_idx ON public.class_documents USING btree (room_id, kind, created_at DESC);

-- Name: class_whiteboards_owner_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX class_whiteboards_owner_idx ON public.class_whiteboards USING btree (owner_id, updated_at DESC);

-- Name: class_whiteboards_room_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX class_whiteboards_room_idx ON public.class_whiteboards USING btree (room_id, updated_at DESC);

-- Name: class_whiteboards_updated_by_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX class_whiteboards_updated_by_idx ON public.class_whiteboards USING btree (updated_by);

-- Name: course_materials_uploaded_by_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX course_materials_uploaded_by_fk_idx ON public.course_materials USING btree (uploaded_by);

-- Name: course_progress_course_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX course_progress_course_id_fk_idx ON public.course_progress USING btree (course_id);

-- Name: enrollments_room_member_idx; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX enrollments_room_member_idx ON public.enrollments USING btree (student_id, room_id) WHERE (course_id IS NULL);

-- Name: establishment_announcements_est_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX establishment_announcements_est_idx ON public.establishment_announcements USING btree (establishment_id, created_at DESC);

-- Name: establishment_classes_name_idx; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX establishment_classes_name_idx ON public.establishment_classes USING btree (establishment_id, lower(TRIM(BOTH FROM name))) WHERE (archived_at IS NULL);

-- Name: establishment_log_est_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX establishment_log_est_idx ON public.establishment_log USING btree (establishment_id, created_at DESC);

-- Name: establishment_members_est_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX establishment_members_est_idx ON public.establishment_members USING btree (establishment_id, role);

-- Name: establishment_students_class_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX establishment_students_class_idx ON public.establishment_students USING btree (class_id);

-- Name: establishment_students_est_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX establishment_students_est_idx ON public.establishment_students USING btree (establishment_id, class_id);

-- Name: establishment_timetable_class_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX establishment_timetable_class_idx ON public.establishment_timetable USING btree (class_id);

-- Name: establishment_timetable_est_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX establishment_timetable_est_idx ON public.establishment_timetable USING btree (establishment_id, weekday);

-- Name: establishment_timetable_room_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX establishment_timetable_room_idx ON public.establishment_timetable USING btree (room_id);

-- Name: establishments_slug_idx; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX establishments_slug_idx ON public.establishments USING btree (slug);

-- Name: exercise_materials_uploaded_by_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX exercise_materials_uploaded_by_fk_idx ON public.exercise_materials USING btree (uploaded_by);

-- Name: gradebook_marks_student_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX gradebook_marks_student_id_fk_idx ON public.gradebook_marks USING btree (student_id);

-- Name: idx_ai_exam_jobs_room; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_ai_exam_jobs_room ON public.ai_exam_jobs USING btree (room_id, created_at DESC);

-- Name: idx_ai_exam_jobs_user; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_ai_exam_jobs_user ON public.ai_exam_jobs USING btree (user_id, created_at DESC);

-- Name: idx_ai_jobs_lookup; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_ai_jobs_lookup ON public.ai_jobs USING btree (user_id, kind, scope, created_at DESC);

-- Name: idx_ai_usage_user; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_ai_usage_user ON public.ai_usage USING btree (user_id, created_at DESC);

-- Name: idx_attendance_room_date; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_attendance_room_date ON public.attendance USING btree (room_id, session_date);

-- Name: idx_attendance_student; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_attendance_student ON public.attendance USING btree (student_id, session_date);

-- Name: idx_chat_calls_callee; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_chat_calls_callee ON public.chat_calls USING btree (callee_id, status, created_at DESC);

-- Name: idx_chat_calls_conv; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_chat_calls_conv ON public.chat_calls USING btree (conversation_id, created_at DESC);

-- Name: idx_chat_conv_student; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_chat_conv_student ON public.chat_conversations USING btree (student_id, last_message_at DESC NULLS LAST);

-- Name: idx_chat_conv_teacher; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_chat_conv_teacher ON public.chat_conversations USING btree (teacher_id, last_message_at DESC NULLS LAST);

-- Name: idx_chat_msg_client; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX idx_chat_msg_client ON public.chat_messages USING btree (conversation_id, client_id) WHERE (client_id IS NOT NULL);

-- Name: idx_chat_msg_conv; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_chat_msg_conv ON public.chat_messages USING btree (conversation_id, created_at DESC);

-- Name: idx_course_materials_course_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_course_materials_course_id ON public.course_materials USING btree (course_id);

-- Name: idx_courses_professor_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_courses_professor_id ON public.courses USING btree (professor_id);

-- Name: idx_courses_room_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_courses_room_id ON public.courses USING btree (room_id);

-- Name: idx_enrollments_course_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_enrollments_course_id ON public.enrollments USING btree (course_id);

-- Name: idx_enrollments_room_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_enrollments_room_id ON public.enrollments USING btree (room_id);

-- Name: idx_enrollments_student_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_enrollments_student_id ON public.enrollments USING btree (student_id);

-- Name: idx_exams_course_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_exams_course_id ON public.exams USING btree (course_id);

-- Name: idx_exercise_materials_exercise_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_exercise_materials_exercise_id ON public.exercise_materials USING btree (exercise_id, uploaded_at);

-- Name: idx_exercise_submissions_student; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_exercise_submissions_student ON public.exercise_submissions USING btree (student_id);

-- Name: idx_exercises_course_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_exercises_course_id ON public.exercises USING btree (course_id);

-- Name: idx_gradebook_columns_room; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_gradebook_columns_room ON public.gradebook_columns USING btree (room_id, term, "position");

-- Name: idx_lab3d_course; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_lab3d_course ON public.lab3d_scenes USING btree (course_id) WHERE is_visible;

-- Name: idx_lab3d_professor; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_lab3d_professor ON public.lab3d_scenes USING btree (professor_id, updated_at DESC);

-- Name: idx_lab3d_room; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_lab3d_room ON public.lab3d_scenes USING btree (room_id) WHERE is_visible;

-- Name: idx_lesson_log_room; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_lesson_log_room ON public.lesson_log USING btree (room_id, lesson_date DESC);

-- Name: idx_lesson_plans_owner; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_lesson_plans_owner ON public.lesson_plans USING btree (owner_id, created_at DESC);

-- Name: idx_library_status; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_library_status ON public.library_items USING btree (status, created_at DESC);

-- Name: idx_live_sessions_room; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_live_sessions_room ON public.live_sessions USING btree (room_id, created_at DESC);

-- Name: idx_notifications_user_created; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_notifications_user_created ON public.notifications USING btree (user_id, created_at DESC);

-- Name: idx_paper_exam_marks_student; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_paper_exam_marks_student ON public.paper_exam_marks USING btree (student_id);

-- Name: idx_paper_exams_column; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_paper_exams_column ON public.paper_exams USING btree (column_id);

-- Name: idx_paper_exams_job; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_paper_exams_job ON public.paper_exams USING btree (exam_job_id);

-- Name: idx_paper_exams_room; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_paper_exams_room ON public.paper_exams USING btree (room_id, exam_date DESC);

-- Name: idx_parent_links_student; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_parent_links_student ON public.parent_links USING btree (student_id);

-- Name: idx_parent_messages_teacher; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_parent_messages_teacher ON public.parent_messages USING btree (teacher_id, created_at DESC);

-- Name: idx_profiles_room_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_profiles_room_id ON public.profiles USING btree (room_id);

-- Name: idx_profiles_username; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_profiles_username ON public.profiles USING btree (username);

-- Name: idx_question_bank_owner; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_question_bank_owner ON public.question_bank USING btree (owner_id, created_at DESC);

-- Name: idx_quiz_answers_question_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_quiz_answers_question_id ON public.quiz_answers USING btree (question_id);

-- Name: idx_quiz_answers_submission_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_quiz_answers_submission_id ON public.quiz_answers USING btree (submission_id);

-- Name: idx_quiz_options_question_order; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_quiz_options_question_order ON public.quiz_options USING btree (question_id, option_order);

-- Name: idx_quiz_questions_exam_order; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_quiz_questions_exam_order ON public.quiz_questions USING btree (exam_id, question_order);

-- Name: idx_quiz_submissions_exam_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_quiz_submissions_exam_id ON public.quiz_submissions USING btree (exam_id);

-- Name: idx_quiz_submissions_student_exam; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_quiz_submissions_student_exam ON public.quiz_submissions USING btree (student_id, exam_id);

-- Name: idx_student_activities_created_at; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_student_activities_created_at ON public.student_activities USING btree (created_at);

-- Name: idx_student_activities_room_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_student_activities_room_id ON public.student_activities USING btree (room_id);

-- Name: idx_student_activities_student_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_student_activities_student_id ON public.student_activities USING btree (student_id);

-- Name: idx_student_notes_student; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_student_notes_student ON public.student_notes USING btree (student_id, created_at DESC);

-- Name: idx_student_sessions_is_active; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_student_sessions_is_active ON public.student_sessions USING btree (is_active);

-- Name: idx_student_sessions_room_active; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_student_sessions_room_active ON public.student_sessions USING btree (room_id, is_active);

-- Name: idx_student_sessions_room_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_student_sessions_room_id ON public.student_sessions USING btree (room_id);

-- Name: idx_student_sessions_student_active; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_student_sessions_student_active ON public.student_sessions USING btree (student_id, is_active);

-- Name: idx_student_sessions_student_id; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_student_sessions_student_id ON public.student_sessions USING btree (student_id);

-- Name: idx_student_transfers_from; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_student_transfers_from ON public.student_transfers USING btree (from_room_id, student_id);

-- Name: idx_student_transfers_student; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_student_transfers_student ON public.student_transfers USING btree (student_id, transferred_at DESC);

-- Name: idx_support_messages_ticket; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_support_messages_ticket ON public.support_messages USING btree (ticket_id, created_at);

-- Name: idx_support_tickets_assigned; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_support_tickets_assigned ON public.support_tickets USING btree (assigned_to, status);

-- Name: idx_support_tickets_author; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_support_tickets_author ON public.support_tickets USING btree (author_id, updated_at DESC);

-- Name: idx_support_tickets_status; Type: INDEX; Schema: public; Owner: -

CREATE INDEX idx_support_tickets_status ON public.support_tickets USING btree (status, updated_at DESC);

-- Name: lesson_log_course_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX lesson_log_course_id_fk_idx ON public.lesson_log USING btree (course_id);

-- Name: lesson_log_exercise_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX lesson_log_exercise_id_fk_idx ON public.lesson_log USING btree (exercise_id);

-- Name: lesson_log_lesson_plan_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX lesson_log_lesson_plan_id_fk_idx ON public.lesson_log USING btree (lesson_plan_id);

-- Name: library_items_owner_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX library_items_owner_id_fk_idx ON public.library_items USING btree (owner_id);

-- Name: live_answers_question_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX live_answers_question_id_fk_idx ON public.live_answers USING btree (question_id);

-- Name: live_answers_student_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX live_answers_student_id_fk_idx ON public.live_answers USING btree (student_id);

-- Name: live_sessions_exam_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX live_sessions_exam_id_fk_idx ON public.live_sessions USING btree (exam_id);

-- Name: meeting_attendance_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX meeting_attendance_idx ON public.meeting_attendance USING btree (meeting_id, user_id);

-- Name: meeting_attendance_open_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX meeting_attendance_open_idx ON public.meeting_attendance USING btree (last_seen_at) WHERE (left_at IS NULL);

-- Name: meeting_attendance_user_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX meeting_attendance_user_id_fk_idx ON public.meeting_attendance USING btree (user_id);

-- Name: meeting_messages_alive_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX meeting_messages_alive_idx ON public.meeting_messages USING btree (meeting_id) WHERE (deleted_at IS NULL);

-- Name: meeting_messages_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX meeting_messages_idx ON public.meeting_messages USING btree (meeting_id, created_at);

-- Name: meeting_messages_sender_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX meeting_messages_sender_id_fk_idx ON public.meeting_messages USING btree (sender_id);

-- Name: meetings_host_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX meetings_host_idx ON public.meetings USING btree (host_id, status);

-- Name: meetings_live_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX meetings_live_idx ON public.meetings USING btree (COALESCE(host_seen_at, started_at, created_at)) WHERE (status = 'live'::text);

-- Name: meetings_room_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX meetings_room_idx ON public.meetings USING btree (room_id, status, scheduled_at DESC);

-- Name: parent_messages_student_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX parent_messages_student_id_fk_idx ON public.parent_messages USING btree (student_id);

-- Name: parent_messages_token_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX parent_messages_token_fk_idx ON public.parent_messages USING btree (token);

-- Name: payments_subscription_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX payments_subscription_id_fk_idx ON public.payments USING btree (subscription_id);

-- Name: payments_teacher_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX payments_teacher_idx ON public.payments USING btree (teacher_id, paid_at DESC);

-- Name: plan_permissions_permission_key_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX plan_permissions_permission_key_fk_idx ON public.plan_permissions USING btree (permission_key);

-- Name: promo_codes_owner_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX promo_codes_owner_id_fk_idx ON public.promo_codes USING btree (owner_id);

-- Name: promo_codes_plan_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX promo_codes_plan_id_fk_idx ON public.promo_codes USING btree (plan_id);

-- Name: question_bank_source_course_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX question_bank_source_course_id_fk_idx ON public.question_bank USING btree (source_course_id);

-- Name: quiz_answers_selected_option_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX quiz_answers_selected_option_id_fk_idx ON public.quiz_answers USING btree (selected_option_id);

-- Name: rooms_establishment_class_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX rooms_establishment_class_idx ON public.rooms USING btree (establishment_class_id) WHERE (establishment_class_id IS NOT NULL);

-- Name: rooms_establishment_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX rooms_establishment_idx ON public.rooms USING btree (establishment_id) WHERE (establishment_id IS NOT NULL);

-- Name: rooms_professor_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX rooms_professor_id_fk_idx ON public.rooms USING btree (professor_id);

-- Name: student_appreciations_student_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX student_appreciations_student_id_fk_idx ON public.student_appreciations USING btree (student_id);

-- Name: student_need_groups_student_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX student_need_groups_student_id_fk_idx ON public.student_need_groups USING btree (student_id);

-- Name: student_notes_author_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX student_notes_author_id_fk_idx ON public.student_notes USING btree (author_id);

-- Name: student_transfers_to_room_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX student_transfers_to_room_id_fk_idx ON public.student_transfers USING btree (to_room_id);

-- Name: subscription_requests_payment_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX subscription_requests_payment_id_fk_idx ON public.subscription_requests USING btree (payment_id);

-- Name: subscription_requests_pending_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX subscription_requests_pending_idx ON public.subscription_requests USING btree (created_at) WHERE (status = 'pending'::text);

-- Name: subscription_requests_plan_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX subscription_requests_plan_id_fk_idx ON public.subscription_requests USING btree (plan_id);

-- Name: subscription_requests_subscription_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX subscription_requests_subscription_id_fk_idx ON public.subscription_requests USING btree (subscription_id);

-- Name: subscription_requests_teacher_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX subscription_requests_teacher_id_fk_idx ON public.subscription_requests USING btree (teacher_id);

-- Name: subscriptions_plan_id_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX subscriptions_plan_id_fk_idx ON public.subscriptions USING btree (plan_id);

-- Name: subscriptions_teacher_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX subscriptions_teacher_idx ON public.subscriptions USING btree (teacher_id, starts_at DESC);

-- Name: teacher_notes_teacher_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX teacher_notes_teacher_idx ON public.teacher_notes USING btree (teacher_id, created_at DESC);

-- Name: teacher_permission_overrides_permission_key_fk_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX teacher_permission_overrides_permission_key_fk_idx ON public.teacher_permission_overrides USING btree (permission_key);

-- Name: app_settings app_settings_keep_history; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER app_settings_keep_history BEFORE UPDATE ON public.app_settings FOR EACH ROW EXECUTE FUNCTION public.app_settings_keep_history();

-- Name: announcements audit_announcements; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_announcements AFTER INSERT OR DELETE OR UPDATE ON public.announcements FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: app_settings audit_app_settings; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_app_settings AFTER INSERT OR DELETE OR UPDATE ON public.app_settings FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: library_items audit_library_items; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_library_items AFTER INSERT OR DELETE OR UPDATE ON public.library_items FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: payments audit_payments; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_payments AFTER INSERT OR DELETE OR UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: plan_modules audit_plan_modules; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_plan_modules AFTER INSERT OR DELETE OR UPDATE ON public.plan_modules FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: plan_permissions audit_plan_permissions; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_plan_permissions AFTER INSERT OR DELETE OR UPDATE ON public.plan_permissions FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: plans audit_plans; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_plans AFTER INSERT OR DELETE OR UPDATE ON public.plans FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: promo_codes audit_promo_codes; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_promo_codes AFTER INSERT OR DELETE OR UPDATE ON public.promo_codes FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: subscription_requests audit_subscription_requests; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_subscription_requests AFTER INSERT OR DELETE OR UPDATE ON public.subscription_requests FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: subscriptions audit_subscriptions; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_subscriptions AFTER INSERT OR DELETE OR UPDATE ON public.subscriptions FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: teacher_accounts audit_teacher_accounts; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_teacher_accounts AFTER INSERT OR DELETE OR UPDATE ON public.teacher_accounts FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: teacher_permission_overrides audit_teacher_permission_overrides; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_teacher_permission_overrides AFTER INSERT OR DELETE OR UPDATE ON public.teacher_permission_overrides FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: user_roles audit_user_roles; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER audit_user_roles AFTER INSERT OR DELETE OR UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- Name: class_documents cdoc_before_update; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER cdoc_before_update BEFORE UPDATE ON public.class_documents FOR EACH ROW EXECUTE FUNCTION public.cdoc_before_update();

-- Name: class_document_files cdoc_enforce_file; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER cdoc_enforce_file BEFORE INSERT ON public.class_document_files FOR EACH ROW EXECUTE FUNCTION public.cdoc_enforce_file();

-- Name: chat_messages chat_message_after; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER chat_message_after AFTER INSERT ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.chat_message_after();

-- Name: chat_messages chat_message_before; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER chat_message_before BEFORE INSERT ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.chat_message_before();

-- Name: courses course_enroll_establishment; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER course_enroll_establishment AFTER INSERT OR UPDATE OF room_id ON public.courses FOR EACH ROW EXECUTE FUNCTION public.course_enroll_establishment();

-- Name: courses courses_publish_at_guard; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER courses_publish_at_guard BEFORE INSERT OR UPDATE OF publish_at ON public.courses FOR EACH ROW EXECUTE FUNCTION public.publish_at_guard();

-- Name: course_materials enforce_course_material; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER enforce_course_material BEFORE INSERT ON public.course_materials FOR EACH ROW EXECUTE FUNCTION public.enforce_course_material();

-- Name: exams enforce_exam_quota; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER enforce_exam_quota BEFORE INSERT ON public.exams FOR EACH ROW EXECUTE FUNCTION public.enforce_exam_quota();

-- Name: rooms enforce_room_quota; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER enforce_room_quota BEFORE INSERT ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.enforce_room_quota();

-- Name: establishment_members establishment_member_defaults; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER establishment_member_defaults AFTER INSERT ON public.establishment_members FOR EACH ROW EXECUTE FUNCTION public.establishment_member_defaults();

-- Name: establishment_students establishment_student_quota; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER establishment_student_quota BEFORE INSERT ON public.establishment_students FOR EACH ROW EXECUTE FUNCTION public.establishment_quota_guard();

-- Name: establishment_members establishment_teacher_quota; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER establishment_teacher_quota BEFORE INSERT ON public.establishment_members FOR EACH ROW EXECUTE FUNCTION public.establishment_quota_guard();

-- Name: exercises exercises_publish_at_guard; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER exercises_publish_at_guard BEFORE INSERT OR UPDATE OF publish_at ON public.exercises FOR EACH ROW EXECUTE FUNCTION public.publish_at_guard();

-- Name: profiles guard_profile_role; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER guard_profile_role BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_profile_role();

-- Name: teacher_permission_overrides override_source_guard; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER override_source_guard BEFORE INSERT OR UPDATE ON public.teacher_permission_overrides FOR EACH ROW EXECUTE FUNCTION public.override_source_guard();

-- Name: permissions permission_follow_full_modules; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER permission_follow_full_modules AFTER INSERT OR UPDATE OF module ON public.permissions FOR EACH ROW EXECUTE FUNCTION public.permission_follow_full_modules();

-- Name: plan_modules plan_module_fill; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER plan_module_fill AFTER INSERT ON public.plan_modules FOR EACH ROW EXECUTE FUNCTION public.plan_module_fill();

-- Name: plan_permissions plan_permission_unfull; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER plan_permission_unfull AFTER DELETE ON public.plan_permissions FOR EACH ROW EXECUTE FUNCTION public.plan_permission_unfull();

-- Name: profiles profile_protect_student_fields; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER profile_protect_student_fields BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.profile_protect_student_fields();

-- Name: profiles profile_room_to_establishment; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER profile_room_to_establishment AFTER INSERT OR UPDATE OF room_id ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.profile_room_to_establishment();

-- Name: rooms rooms_archive_guard; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER rooms_archive_guard BEFORE UPDATE OF archived_at ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.rooms_archive_guard();

-- Name: rooms rooms_establishment_guard; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER rooms_establishment_guard BEFORE INSERT OR UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.rooms_establishment_guard();

-- Name: student_notes student_notes_guard; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER student_notes_guard BEFORE INSERT OR UPDATE ON public.student_notes FOR EACH ROW EXECUTE FUNCTION public.student_notes_guard();

-- Name: support_messages support_attachments_guard; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER support_attachments_guard BEFORE INSERT ON public.support_messages FOR EACH ROW EXECUTE FUNCTION public.support_attachments_guard();

-- Name: support_messages support_message_after; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER support_message_after AFTER INSERT ON public.support_messages FOR EACH ROW EXECUTE FUNCTION public.support_message_after();

-- Name: support_tickets support_ticket_guard; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER support_ticket_guard BEFORE UPDATE ON public.support_tickets FOR EACH ROW EXECUTE FUNCTION public.support_ticket_guard();

-- Name: establishments touch_establishments; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER touch_establishments BEFORE UPDATE ON public.establishments FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Name: plans touch_plans; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER touch_plans BEFORE UPDATE ON public.plans FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Name: teacher_accounts touch_teacher_accounts; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER touch_teacher_accounts BEFORE UPDATE ON public.teacher_accounts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Name: paper_exams trg_paper_exam_column; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER trg_paper_exam_column BEFORE INSERT OR UPDATE ON public.paper_exams FOR EACH ROW EXECUTE FUNCTION public.paper_exam_column();

-- Name: paper_exam_marks trg_paper_exam_mark_to_gradebook; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER trg_paper_exam_mark_to_gradebook AFTER INSERT OR UPDATE ON public.paper_exam_marks FOR EACH ROW EXECUTE FUNCTION public.paper_exam_mark_to_gradebook();

-- Name: paper_exams trg_paper_exam_zero_rule; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER trg_paper_exam_zero_rule AFTER UPDATE OF zero_unjustified ON public.paper_exams FOR EACH ROW WHEN ((old.zero_unjustified IS DISTINCT FROM new.zero_unjustified)) EXECUTE FUNCTION public.paper_exam_zero_rule();

-- Name: enrollments trigger_set_enrollment_room_id; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER trigger_set_enrollment_room_id BEFORE INSERT ON public.enrollments FOR EACH ROW EXECUTE FUNCTION public.set_enrollment_room_id();

-- Name: courses update_courses_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER update_courses_updated_at BEFORE UPDATE ON public.courses FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Name: exams update_exams_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER update_exams_updated_at BEFORE UPDATE ON public.exams FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Name: exercises update_exercises_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER update_exercises_updated_at BEFORE UPDATE ON public.exercises FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Name: notifications update_notifications_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER update_notifications_updated_at BEFORE UPDATE ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Name: password_reset_requests update_password_reset_requests_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER update_password_reset_requests_updated_at BEFORE UPDATE ON public.password_reset_requests FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Name: profiles update_profiles_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Name: quiz_questions update_quiz_questions_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER update_quiz_questions_updated_at BEFORE UPDATE ON public.quiz_questions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Name: rooms update_rooms_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER update_rooms_updated_at BEFORE UPDATE ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Name: student_sessions update_student_sessions_duration; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER update_student_sessions_duration BEFORE UPDATE ON public.student_sessions FOR EACH ROW EXECUTE FUNCTION public.update_session_duration();

-- Name: student_sessions update_student_sessions_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER update_student_sessions_updated_at BEFORE UPDATE ON public.student_sessions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Name: class_whiteboards wb_before_update; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER wb_before_update BEFORE UPDATE ON public.class_whiteboards FOR EACH ROW EXECUTE FUNCTION public.wb_before_update();

-- Name: ai_exam_jobs ai_exam_jobs_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_exam_jobs
    ADD CONSTRAINT ai_exam_jobs_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE SET NULL;

-- Name: ai_exam_jobs ai_exam_jobs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_exam_jobs
    ADD CONSTRAINT ai_exam_jobs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: ai_jobs ai_jobs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_jobs
    ADD CONSTRAINT ai_jobs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: ai_usage ai_usage_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ai_usage
    ADD CONSTRAINT ai_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: announcement_dismissals announcement_dismissals_announcement_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.announcement_dismissals
    ADD CONSTRAINT announcement_dismissals_announcement_id_fkey FOREIGN KEY (announcement_id) REFERENCES public.announcements(id) ON DELETE CASCADE;

-- Name: announcement_dismissals announcement_dismissals_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.announcement_dismissals
    ADD CONSTRAINT announcement_dismissals_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: announcements announcements_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.announcements
    ADD CONSTRAINT announcements_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.plans(id) ON DELETE CASCADE;

-- Name: app_settings app_settings_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.app_settings
    ADD CONSTRAINT app_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;

-- Name: attendance attendance_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: attendance attendance_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: chat_calls chat_calls_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_calls
    ADD CONSTRAINT chat_calls_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.chat_conversations(id) ON DELETE CASCADE;

-- Name: chat_conversations chat_conversations_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT chat_conversations_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: chat_conversations chat_conversations_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_conversations
    ADD CONSTRAINT chat_conversations_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: chat_messages chat_messages_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.chat_conversations(id) ON DELETE CASCADE;

-- Name: chat_messages chat_messages_reply_to_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_reply_to_fkey FOREIGN KEY (reply_to) REFERENCES public.chat_messages(id) ON DELETE SET NULL;

-- Name: chat_reactions chat_reactions_message_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_reactions
    ADD CONSTRAINT chat_reactions_message_id_fkey FOREIGN KEY (message_id) REFERENCES public.chat_messages(id) ON DELETE CASCADE;

-- Name: chat_settings chat_settings_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.chat_settings
    ADD CONSTRAINT chat_settings_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: class_document_files class_document_files_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.class_document_files
    ADD CONSTRAINT class_document_files_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.class_documents(id) ON DELETE CASCADE;

-- Name: class_documents class_documents_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.class_documents
    ADD CONSTRAINT class_documents_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Name: class_documents class_documents_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.class_documents
    ADD CONSTRAINT class_documents_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: class_whiteboards class_whiteboards_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.class_whiteboards
    ADD CONSTRAINT class_whiteboards_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Name: class_whiteboards class_whiteboards_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.class_whiteboards
    ADD CONSTRAINT class_whiteboards_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: class_whiteboards class_whiteboards_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.class_whiteboards
    ADD CONSTRAINT class_whiteboards_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Name: course_materials course_materials_course_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.course_materials
    ADD CONSTRAINT course_materials_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE;

-- Name: course_materials course_materials_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.course_materials
    ADD CONSTRAINT course_materials_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES auth.users(id);

-- Name: course_progress course_progress_course_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.course_progress
    ADD CONSTRAINT course_progress_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE;

-- Name: course_progress course_progress_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.course_progress
    ADD CONSTRAINT course_progress_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: courses courses_professor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.courses
    ADD CONSTRAINT courses_professor_id_fkey FOREIGN KEY (professor_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: courses courses_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.courses
    ADD CONSTRAINT courses_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: enrollments enrollments_course_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.enrollments
    ADD CONSTRAINT enrollments_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE;

-- Name: enrollments enrollments_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.enrollments
    ADD CONSTRAINT enrollments_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: enrollments enrollments_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.enrollments
    ADD CONSTRAINT enrollments_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: establishment_announcements establishment_announcements_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_announcements
    ADD CONSTRAINT establishment_announcements_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.establishment_classes(id) ON DELETE SET NULL;

-- Name: establishment_announcements establishment_announcements_establishment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_announcements
    ADD CONSTRAINT establishment_announcements_establishment_id_fkey FOREIGN KEY (establishment_id) REFERENCES public.establishments(id) ON DELETE CASCADE;

-- Name: establishment_classes establishment_classes_establishment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_classes
    ADD CONSTRAINT establishment_classes_establishment_id_fkey FOREIGN KEY (establishment_id) REFERENCES public.establishments(id) ON DELETE CASCADE;

-- Name: establishment_log establishment_log_establishment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_log
    ADD CONSTRAINT establishment_log_establishment_id_fkey FOREIGN KEY (establishment_id) REFERENCES public.establishments(id) ON DELETE CASCADE;

-- Name: establishment_members establishment_members_establishment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_members
    ADD CONSTRAINT establishment_members_establishment_id_fkey FOREIGN KEY (establishment_id) REFERENCES public.establishments(id) ON DELETE CASCADE;

-- Name: establishment_members establishment_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_members
    ADD CONSTRAINT establishment_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: establishment_students establishment_students_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_students
    ADD CONSTRAINT establishment_students_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.establishment_classes(id) ON DELETE SET NULL;

-- Name: establishment_students establishment_students_establishment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_students
    ADD CONSTRAINT establishment_students_establishment_id_fkey FOREIGN KEY (establishment_id) REFERENCES public.establishments(id) ON DELETE CASCADE;

-- Name: establishment_students establishment_students_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_students
    ADD CONSTRAINT establishment_students_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: establishment_timetable establishment_timetable_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_timetable
    ADD CONSTRAINT establishment_timetable_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.establishment_classes(id) ON DELETE CASCADE;

-- Name: establishment_timetable establishment_timetable_establishment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_timetable
    ADD CONSTRAINT establishment_timetable_establishment_id_fkey FOREIGN KEY (establishment_id) REFERENCES public.establishments(id) ON DELETE CASCADE;

-- Name: establishment_timetable establishment_timetable_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishment_timetable
    ADD CONSTRAINT establishment_timetable_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: establishments establishments_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.establishments
    ADD CONSTRAINT establishments_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.plans(id);

-- Name: exams exams_course_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.exams
    ADD CONSTRAINT exams_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE;

-- Name: exercise_materials exercise_materials_exercise_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.exercise_materials
    ADD CONSTRAINT exercise_materials_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE CASCADE;

-- Name: exercise_materials exercise_materials_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.exercise_materials
    ADD CONSTRAINT exercise_materials_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES auth.users(id) ON DELETE SET NULL;

-- Name: exercise_submissions exercise_submissions_exercise_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.exercise_submissions
    ADD CONSTRAINT exercise_submissions_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE CASCADE;

-- Name: exercise_submissions exercise_submissions_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.exercise_submissions
    ADD CONSTRAINT exercise_submissions_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: exercises exercises_course_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE;

-- Name: quiz_answers fk_quiz_answers_option; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.quiz_answers
    ADD CONSTRAINT fk_quiz_answers_option FOREIGN KEY (selected_option_id) REFERENCES public.quiz_options(id) ON DELETE SET NULL;

-- Name: quiz_questions fk_quiz_questions_exam; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.quiz_questions
    ADD CONSTRAINT fk_quiz_questions_exam FOREIGN KEY (exam_id) REFERENCES public.exams(id) ON DELETE CASCADE;

-- Name: gradebook_columns gradebook_columns_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.gradebook_columns
    ADD CONSTRAINT gradebook_columns_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id) ON DELETE CASCADE;

-- Name: gradebook_marks gradebook_marks_column_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.gradebook_marks
    ADD CONSTRAINT gradebook_marks_column_id_fkey FOREIGN KEY (column_id) REFERENCES public.gradebook_columns(id) ON DELETE CASCADE;

-- Name: gradebook_marks gradebook_marks_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.gradebook_marks
    ADD CONSTRAINT gradebook_marks_student_id_fkey FOREIGN KEY (student_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: lab3d_scenes lab3d_scenes_course_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.lab3d_scenes
    ADD CONSTRAINT lab3d_scenes_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE SET NULL;
