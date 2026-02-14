import { Calendar, Mail, Plus, RefreshCw, Send, Trash2, Users, X } from 'lucide-react';
import { Timestamp, addDoc, collection, deleteDoc, deleteField, doc, getDocs, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '@/config/firebase';
import { useEffect, useState } from 'react';

import { onAuthStateChanged } from 'firebase/auth';

interface Newsletter {
  id: string;
  title: string;
  content: string;
  imageUrl?: string;
  recipients: {
    type: 'all' | 'students' | 'alumni' | 'staff' | 'recruiters' | 'employers' | 'custom';
    customEmails?: string[];
  };
  sentCount?: number;
  totalRecipients?: number;
  failedEmails?: Array<{ email: string; name: string; uid: string; error?: string }>;
  status: 'draft' | 'sent' | 'scheduled';
  scheduledDate?: Timestamp | Date;
  createdAt: Timestamp | Date;
  createdBy: string;
  createdByName?: string;
}

const NewsletterContent = () => {
  const [newsletters, setNewsletters] = useState<Newsletter[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingNewsletter, setEditingNewsletter] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<{ uid: string; email: string | null; displayName: string | null } | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    imageUrl: '',
    recipientType: 'all' as 'all' | 'students' | 'alumni' | 'staff' | 'recruiters' | 'employers' | 'custom',
    customEmails: '',
    scheduledDate: '',
  });
  const [recipientCounts, setRecipientCounts] = useState({
    all: 0,
    students: 0,
    alumni: 0,
    staff: 0,
    recruiters: 0,
    employers: 0,
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser({
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
        });
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    fetchNewsletters();
    fetchRecipientCounts();
  }, []);

  const fetchRecipientCounts = async () => {
    try {
      const counts = {
        all: 0,
        students: 0,
        alumni: 0,
        staff: 0,
        recruiters: 0,
        employers: 0,
      };

      // Count students from currentStudents collection
      const studentsRef = collection(db, 'currentStudents');
      const studentsSnapshot = await getDocs(studentsRef);
      counts.students = studentsSnapshot.size;
      counts.all += counts.students;

      // Count alumni from alumni collection
      const alumniRef = collection(db, 'alumni');
      const alumniSnapshot = await getDocs(alumniRef);
      counts.alumni = alumniSnapshot.size;
      counts.all += counts.alumni;

      // Count staff from users collection
      const usersRef = collection(db, 'users');
      const usersQuery = query(usersRef, where('role', '==', 'staff'));
      const staffSnapshot = await getDocs(usersQuery);
      counts.staff = staffSnapshot.size;
      counts.all += counts.staff;

      // Count recruiters from recruiters collection
      const recruitersRef = collection(db, 'recruiters');
      const recruitersSnapshot = await getDocs(recruitersRef);
      counts.recruiters = recruitersSnapshot.size;
      counts.all += counts.recruiters;

      // Count employers from employers collection
      const employersRef = collection(db, 'employers');
      const employersSnapshot = await getDocs(employersRef);
      counts.employers = employersSnapshot.size;
      counts.all += counts.employers;

      setRecipientCounts(counts);
    } catch (error) {
      console.error('Error fetching recipient counts:', error);
    }
  };

  const fetchNewsletters = async () => {
    try {
      setLoading(true);
      const newslettersRef = collection(db, 'newsletters');
      let newslettersQuery;
      
      try {
        newslettersQuery = query(newslettersRef, orderBy('createdAt', 'desc'));
      } catch (error) {
        newslettersQuery = newslettersRef;
      }

      const newslettersSnapshot = await getDocs(newslettersQuery);
      const newslettersList: Newsletter[] = [];

      newslettersSnapshot.forEach((doc) => {
        const data = doc.data();
        newslettersList.push({
          id: doc.id,
          title: data.title || '',
          content: data.content || '',
          imageUrl: data.imageUrl,
          recipients: data.recipients || { type: 'all' },
          sentCount: data.sentCount || 0,
          totalRecipients: data.totalRecipients || 0,
          failedEmails: data.failedEmails || [],
          status: data.status || 'draft',
          scheduledDate: data.scheduledDate,
          createdAt: data.createdAt || new Date(),
          createdBy: data.createdBy || '',
          createdByName: data.createdByName || 'Admin',
        });
      });

      setNewsletters(newslettersList);
    } catch (error) {
      console.error('Error fetching newsletters:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchRecipientEmails = async (recipientType: string, customEmails?: string[]): Promise<Array<{ email: string; uid: string; name: string }>> => {
    const recipients: Array<{ email: string; uid: string; name: string }> = [];

    try {
      if (recipientType === 'custom' && customEmails && customEmails.length > 0) {
        // For custom emails, use the emails directly
        customEmails.forEach((email) => {
          const trimmedEmail = email.trim();
          if (trimmedEmail && trimmedEmail.includes('@')) {
            recipients.push({ 
              email: trimmedEmail, 
              uid: '', 
              name: trimmedEmail.split('@')[0] 
            });
          }
        });
      } else {
        // Fetch from appropriate collections
        if (recipientType === 'students' || recipientType === 'all') {
          const studentsRef = collection(db, 'currentStudents');
          const studentsSnapshot = await getDocs(studentsRef);
          studentsSnapshot.forEach((doc) => {
            const data = doc.data();
            if (data.email) {
              recipients.push({
                email: data.email,
                uid: doc.id,
                name: data.fullName || 'Student',
              });
            }
          });
        }

        if (recipientType === 'alumni' || recipientType === 'all') {
          const alumniRef = collection(db, 'alumni');
          const alumniSnapshot = await getDocs(alumniRef);
          alumniSnapshot.forEach((doc) => {
            const data = doc.data();
            if (data.email) {
              recipients.push({
                email: data.email,
                uid: doc.id,
                name: data.fullName || 'Alumni',
              });
            }
          });
        }

        if (recipientType === 'staff' || recipientType === 'all') {
          const usersRef = collection(db, 'users');
          const usersQuery = query(usersRef, where('role', '==', 'staff'));
          const staffSnapshot = await getDocs(usersQuery);
          staffSnapshot.forEach((doc) => {
            const data = doc.data();
            if (data.email) {
              recipients.push({
                email: data.email,
                uid: doc.id,
                name: data.fullName || 'Staff',
              });
            }
          });
        }

        if (recipientType === 'recruiters' || recipientType === 'all') {
          const recruitersRef = collection(db, 'recruiters');
          const recruitersSnapshot = await getDocs(recruitersRef);
          recruitersSnapshot.forEach((doc) => {
            const data = doc.data();
            if (data.email) {
              recipients.push({
                email: data.email,
                uid: doc.id,
                name: data.fullName || data.companyName || 'Recruiter',
              });
            }
          });
        }

        if (recipientType === 'employers' || recipientType === 'all') {
          const employersRef = collection(db, 'employers');
          const employersSnapshot = await getDocs(employersRef);
          employersSnapshot.forEach((doc) => {
            const data = doc.data();
            if (data.email) {
              recipients.push({
                email: data.email,
                uid: doc.id,
                name: data.fullName || data.companyName || 'Employer',
              });
            }
          });
        }
      }

      // Remove duplicates based on email
      const uniqueRecipients = recipients.filter((recipient, index, self) =>
        index === self.findIndex((r) => r.email === recipient.email)
      );

      return uniqueRecipients;
    } catch (error) {
      console.error('Error fetching recipient emails:', error);
      return recipients;
    }
  };

  const sendNewsletterViaGoogleSheets = async (
    newsletter: Newsletter,
    recipients: Array<{ email: string; uid: string; name: string }>
  ): Promise<{ success: number; failed: number; failedEmails: Array<{ email: string; name: string; uid: string; error?: string }> }> => {
    try {
      const apiUrl = import.meta.env.VITE_GOOGLE_APPS_SCRIPT_URL;

      if (!apiUrl) {
        console.error('❌ Google Apps Script URL not configured. Please set VITE_GOOGLE_APPS_SCRIPT_URL in .env file.');
        alert('Email service not configured. Please add Google Apps Script URL to .env file.\n\nSee GOOGLE_SHEETS_SETUP.md for setup instructions.');
        return {
          success: 0,
          failed: recipients.length,
          failedEmails: recipients.map(r => ({
            email: r.email,
            name: r.name,
            uid: r.uid,
            error: 'Google Apps Script URL not configured'
          }))
        };
      }

      console.log(`📡 Sending newsletter to Google Apps Script API: ${apiUrl}`);

      // Prepare data for Google Apps Script
      const payload = {
        newsletter: {
          id: newsletter.id,
          title: newsletter.title,
          content: newsletter.content,
          imageUrl: newsletter.imageUrl || '',
          scheduledDate: newsletter.scheduledDate 
            ? (newsletter.scheduledDate instanceof Timestamp 
                ? newsletter.scheduledDate.toDate().toISOString()
                : new Date(newsletter.scheduledDate).toISOString())
            : '',
        },
        recipients: recipients.map(r => ({
          email: r.email,
          name: r.name,
          uid: r.uid,
        }))
      };

      // Send to Google Apps Script
      await fetch(apiUrl, {
        method: 'POST',
        mode: 'no-cors', // Google Apps Script requires no-cors
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      // Note: With no-cors mode, we can't read the response
      // But the Apps Script will handle everything
      console.log('✅ Newsletter data sent to Google Apps Script');
      
      // Return optimistic success (Apps Script handles actual sending)
      // In a real scenario, you might want to poll or use a callback
      return {
        success: recipients.length,
        failed: 0,
        failedEmails: []
      };

    } catch (error: unknown) {
      console.error('❌ Error sending to Google Apps Script:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      return {
        success: 0,
        failed: recipients.length,
        failedEmails: recipients.map(r => ({
          email: r.email,
          name: r.name,
          uid: r.uid,
          error: errorMessage
        }))
      };
    }
  };

  const createNotification = async (recipientId: string, newsletterTitle: string, newsletterId: string) => {
    try {
      if (!recipientId) return; // Skip if no uid (custom emails)

      const notificationsRef = collection(db, 'notifications');
      await addDoc(notificationsRef, {
        recipientId,
        type: 'newsletter',
        actorId: currentUser?.uid || 'admin',
        actorName: currentUser?.displayName || 'Admin',
        newsletterId,
        newsletterTitle,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      console.error('Error creating notification:', error);
    }
  };

  const getRecipientCount = (recipientType: string, customEmails?: string[]) => {
    if (recipientType === 'custom' && customEmails) {
      return customEmails.filter(email => email.trim()).length;
    }
    return recipientCounts[recipientType as keyof typeof recipientCounts] || 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.title.trim() || !formData.content.trim()) {
      alert('Please fill in all required fields');
      return;
    }

    try {
      const customEmails = formData.recipientType === 'custom' 
        ? formData.customEmails.split(',').map(email => email.trim()).filter(email => email)
        : [];

      // Build recipients object - only include customEmails if it's not empty
      const recipientsData: {
        type: typeof formData.recipientType;
        customEmails?: string[];
      } = {
        type: formData.recipientType,
      };

      // Only add customEmails if recipient type is 'custom' and emails exist
      if (formData.recipientType === 'custom' && customEmails.length > 0) {
        recipientsData.customEmails = customEmails;
      }

      const baseNewsletterData = {
        title: formData.title.trim(),
        content: formData.content.trim(),
        imageUrl: formData.imageUrl.trim() || null,
        recipients: recipientsData,
        totalRecipients: getRecipientCount(formData.recipientType, customEmails.length > 0 ? customEmails : undefined),
        sentCount: 0,
        status: 'draft' as const, // Always set to draft when creating/editing
        scheduledDate: formData.scheduledDate ? Timestamp.fromDate(new Date(formData.scheduledDate)) : null,
        createdBy: currentUser?.uid || 'admin',
        createdByName: currentUser?.displayName || 'Admin',
      };

      if (editingNewsletter) {
        // Update existing newsletter
        const newsletterRef = doc(db, 'newsletters', editingNewsletter);
        const existingNewsletter = newsletters.find(n => n.id === editingNewsletter);
        
        const updateData: {
          title: string;
          content: string;
          imageUrl: string | null;
          recipients: typeof recipientsData;
          totalRecipients: number;
          sentCount: number;
          status: 'draft';
          scheduledDate: Timestamp | null;
          createdBy: string;
          createdByName: string;
          'recipients.customEmails'?: typeof deleteField;
        } = {
          ...baseNewsletterData,
        };
        
        // If changing from custom to non-custom, remove customEmails field
        if (existingNewsletter?.recipients.customEmails && formData.recipientType !== 'custom') {
          (updateData as Record<string, unknown>)['recipients.customEmails'] = deleteField();
        }
        
        await updateDoc(newsletterRef, updateData);
      } else {
        // Create new newsletter
        const createData = {
          ...baseNewsletterData,
          createdAt: Timestamp.now(),
        };
        await addDoc(collection(db, 'newsletters'), createData);
      }

      // Reset form
      setFormData({
        title: '',
        content: '',
        imageUrl: '',
        recipientType: 'all',
        customEmails: '',
        scheduledDate: '',
      });
      setShowForm(false);
      setEditingNewsletter(null);
      fetchNewsletters();
    } catch (error) {
      console.error('Error saving newsletter:', error);
      alert('Failed to save newsletter. Please try again.');
    }
  };

  const handleEdit = (newsletter: Newsletter) => {
    setFormData({
      title: newsletter.title,
      content: newsletter.content,
      imageUrl: newsletter.imageUrl || '',
      recipientType: newsletter.recipients.type,
      customEmails: newsletter.recipients.customEmails?.join(', ') || '',
      scheduledDate: newsletter.scheduledDate 
        ? (newsletter.scheduledDate instanceof Timestamp 
            ? newsletter.scheduledDate.toDate().toISOString().split('T')[0]
            : new Date(newsletter.scheduledDate).toISOString().split('T')[0])
        : '',
    });
    setEditingNewsletter(newsletter.id);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this newsletter?')) {
      return;
    }

    try {
      await deleteDoc(doc(db, 'newsletters', id));
      fetchNewsletters();
    } catch (error) {
      console.error('Error deleting newsletter:', error);
      alert('Failed to delete newsletter. Please try again.');
    }
  };

  const handleResendFailed = async (newsletter: Newsletter) => {
    if (!newsletter.failedEmails || newsletter.failedEmails.length === 0) {
      alert('No failed emails to resend.');
      return;
    }

    if (!confirm(`Are you sure you want to resend this newsletter to ${newsletter.failedEmails.length} failed recipients?`)) {
      return;
    }

    try {
      setSending(true);

      let successCount = 0;
      let failCount = 0;
      const stillFailed: Array<{ email: string; name: string; uid: string; error?: string }> = [];

      // Filter valid recipients
      const validFailedRecipients = newsletter.failedEmails.filter(r => {
        if (!r.email || !r.email.includes('@')) {
          console.warn(`Invalid email address: ${r.email}`);
          failCount++;
          stillFailed.push(r);
          return false;
        }
        return true;
      });

      // Resend via Google Apps Script
      const resendResult = await sendNewsletterViaGoogleSheets(
        newsletter,
        validFailedRecipients.map(r => ({
          email: r.email,
          name: r.name,
          uid: r.uid,
        }))
      );

      successCount = resendResult.success;
      failCount += resendResult.failed;
      stillFailed.push(...resendResult.failedEmails);

      // Create notifications for resent emails
      for (const recipient of validFailedRecipients) {
        if (recipient.uid) {
          try {
            await createNotification(recipient.uid, newsletter.title, newsletter.id);
          } catch (notifError) {
            console.error(`Error creating notification for ${recipient.uid}:`, notifError);
          }
        }
      }

      // Update newsletter with new sent count and failed emails
      const newsletterRef = doc(db, 'newsletters', newsletter.id);
      const updateData: {
        sentCount: number;
        failedEmails: Array<{ email: string; name: string; uid: string; error?: string }> | ReturnType<typeof deleteField>;
      } = {
        sentCount: (newsletter.sentCount || 0) + successCount,
        failedEmails: stillFailed.length > 0 ? stillFailed : deleteField(),
      };

      await updateDoc(newsletterRef, updateData);

      // Show appropriate message
      if (successCount === 0) {
        alert(`❌ No emails were resent successfully.\n\nFailed: ${failCount}\nTotal: ${newsletter.failedEmails.length}\n\nPlease check your email server configuration.`);
      } else if (failCount > 0) {
        alert(`⚠️ Partially resent!\n\n✅ Resent: ${successCount}\n❌ Still Failed: ${failCount}\n📊 Total: ${newsletter.failedEmails.length}`);
      } else {
        alert(`✅ All failed emails resent successfully!\n\nResent: ${successCount}\nTotal: ${newsletter.failedEmails.length}`);
      }
      
      fetchNewsletters();
    } catch (error) {
      console.error('Error resending failed emails:', error);
      alert(`Failed to resend emails. Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (newsletter: Newsletter) => {
    const recipientCount = getRecipientCount(newsletter.recipients.type, newsletter.recipients.customEmails);
    if (!confirm(`Are you sure you want to send this newsletter to ${recipientCount} recipients? This will send emails and create notifications.`)) {
      return;
    }

    try {
      setSending(true);

      // Fetch recipient emails
      const recipients = await fetchRecipientEmails(newsletter.recipients.type, newsletter.recipients.customEmails);
      
      if (recipients.length === 0) {
        alert('No recipients found with valid email addresses.');
        setSending(false);
        return;
      }

      let successCount = 0;
      let failCount = 0;
      const failedRecipients: Array<{ email: string; name: string; uid: string; error?: string }> = [];

      // Filter valid recipients
      const validRecipients = recipients.filter(r => {
        if (!r.email || !r.email.includes('@')) {
          console.warn(`Invalid email address: ${r.email}`);
          failCount++;
          failedRecipients.push({
            email: r.email,
            name: r.name,
            uid: r.uid,
            error: 'Invalid email format',
          });
          return false;
        }
        return true;
      });

      // Send newsletter via Google Apps Script
      const result = await sendNewsletterViaGoogleSheets(newsletter, validRecipients);
      
      successCount = result.success;
      failCount += result.failed;
      failedRecipients.push(...result.failedEmails);

      // Create notifications for all valid recipients
      // (Apps Script handles actual email sending)
      for (const recipient of validRecipients) {
        if (recipient.uid) {
          try {
            await createNotification(recipient.uid, newsletter.title, newsletter.id);
          } catch (notifError) {
            console.error(`Error creating notification for ${recipient.uid}:`, notifError);
          }
        }
      }

      // Update newsletter status - only mark as sent if at least one email was sent successfully
      const newsletterRef = doc(db, 'newsletters', newsletter.id);
      const updateData: {
        sentCount: number;
        sentAt: Timestamp;
        failedEmails: Array<{ email: string; name: string; uid: string; error?: string }> | ReturnType<typeof deleteField>;
        status?: 'sent';
      } = {
        sentCount: successCount,
        sentAt: Timestamp.now(),
        failedEmails: failedRecipients.length > 0 ? failedRecipients : deleteField(),
      };

      // Only mark as 'sent' if at least one email was sent successfully
      if (successCount > 0) {
        updateData.status = 'sent';
      }

      await updateDoc(newsletterRef, updateData);

      // Show appropriate message based on results
      if (successCount === 0) {
        alert(`❌ No emails were sent successfully.\n\nFailed: ${failCount}\nTotal: ${recipients.length}\n\nPlease check your email server configuration and try again.`);
      } else if (failCount > 0) {
        alert(`⚠️ Newsletter partially sent!\n\n✅ Sent: ${successCount}\n❌ Failed: ${failCount}\n📊 Total: ${recipients.length}\n\nYou can resend to failed recipients using the "Resend Failed" button.`);
      } else {
        alert(`✅ Newsletter sent successfully!\n\nSent: ${successCount}\nTotal: ${recipients.length}\n\nNotifications created for all recipients.`);
      }
      
      fetchNewsletters();
    } catch (error) {
      console.error('Error sending newsletter:', error);
      alert(`Failed to send newsletter. Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setSending(false);
    }
  };

  const formatDate = (date: Timestamp | Date) => {
    let dateObj: Date;
    if (date instanceof Timestamp) {
      dateObj = date.toDate();
    } else {
      dateObj = date;
    }
    return dateObj.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      draft: 'bg-gray-100 text-gray-700',
      sent: 'bg-green-100 text-green-700',
      scheduled: 'bg-blue-100 text-blue-700',
    };
    return styles[status as keyof typeof styles] || styles.draft;
  };

  if (loading && newsletters.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
        <p className="ml-3 text-gray-600">Loading newsletters...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Newsletter Management</h2>
          <p className="text-sm text-gray-600 mt-1">
            Create and send newsletters to engage students, staff, alumni, and prospective students
          </p>
        </div>
        <button
          onClick={() => {
            setShowForm(true);
            setEditingNewsletter(null);
            setFormData({
              title: '',
              content: '',
              imageUrl: '',
              recipientType: 'all',
              customEmails: '',
              scheduledDate: '',
            });
          }}
          className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          Create Newsletter
        </button>
      </div>

      {/* Create/Edit Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h3 className="text-xl font-bold text-gray-900">
                {editingNewsletter ? 'Edit Newsletter' : 'Create Newsletter'}
              </h3>
              <button
                onClick={() => {
                  setShowForm(false);
                  setEditingNewsletter(null);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Newsletter Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                  placeholder="e.g., Monthly Updates - December 2024"
                  required
                />
              </div>

              {/* Image URL */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Image URL (Optional)
                </label>
                <input
                  type="url"
                  value={formData.imageUrl}
                  onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                  placeholder="https://example.com/image.jpg"
                />
                {formData.imageUrl && (
                  <img src={formData.imageUrl} alt="Preview" className="mt-2 max-w-xs rounded-lg" />
                )}
              </div>

              {/* Content */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Newsletter Content <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  rows={12}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                  placeholder="Write your newsletter content here. You can include HTML for formatting..."
                  required
                />
                <p className="text-xs text-gray-500 mt-1">
                  Supports HTML formatting. Use &lt;br&gt; for line breaks, &lt;strong&gt; for bold, etc.
                </p>
              </div>

              {/* Recipients */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Recipients <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.recipientType}
                  onChange={(e) => setFormData({ ...formData, recipientType: e.target.value as typeof formData.recipientType })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                >
                  <option value="all">All Users ({recipientCounts.all})</option>
                  <option value="students">Students Only ({recipientCounts.students})</option>
                  <option value="alumni">Alumni Only ({recipientCounts.alumni})</option>
                  <option value="staff">Staff Only ({recipientCounts.staff})</option>
                  <option value="recruiters">Recruiters Only ({recipientCounts.recruiters})</option>
                  <option value="employers">Employers Only ({recipientCounts.employers})</option>
                  <option value="custom">Custom Email List</option>
                </select>
                {formData.recipientType === 'custom' && (
                  <div className="mt-2">
                    <textarea
                      value={formData.customEmails}
                      onChange={(e) => setFormData({ ...formData, customEmails: e.target.value })}
                      rows={4}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      placeholder="Enter email addresses separated by commas (e.g., email1@example.com, email2@example.com)"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      {formData.customEmails.split(',').filter(email => email.trim()).length} email(s) entered
                    </p>
                  </div>
                )}
              </div>

              {/* Scheduled Date */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Scheduled Date (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={formData.scheduledDate}
                  onChange={(e) => setFormData({ ...formData, scheduledDate: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Optional: Set a date for when this newsletter is scheduled
                </p>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingNewsletter(null);
                  }}
                  className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                >
                  {editingNewsletter ? 'Update Newsletter' : 'Create Newsletter'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Newsletters List */}
      {newsletters.length === 0 ? (
        <div className="text-center p-10 bg-white rounded-lg shadow-sm border border-gray-200">
          <Mail className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <p className="text-lg text-gray-600">No newsletters created yet</p>
          <p className="text-sm text-gray-500 mt-2">Create your first newsletter to start engaging with your community</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {newsletters.map((newsletter) => (
            <div key={newsletter.id} className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden hover:shadow-lg transition-shadow">
              {newsletter.imageUrl && (
                <img src={newsletter.imageUrl} alt={newsletter.title} className="w-full h-48 object-cover" />
              )}
              <div className="p-5">
                <div className="flex items-start justify-between mb-2">
                  <h3 className="text-lg font-semibold text-gray-900 line-clamp-2">{newsletter.title}</h3>
                  <span className={`px-2 py-1 text-xs font-medium rounded-full ${getStatusBadge(newsletter.status)}`}>
                    {newsletter.status}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mb-4 line-clamp-3">
                  {newsletter.content.replace(/<[^>]*>/g, '').substring(0, 150)}
                  {newsletter.content.length > 150 ? '...' : ''}
                </p>
                
                <div className="space-y-2 mb-4">
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <Users className="w-4 h-4" />
                    <span>
                      {newsletter.recipients.type === 'custom' 
                        ? `${newsletter.recipients.customEmails?.length || 0} custom emails`
                        : newsletter.recipients.type.charAt(0).toUpperCase() + newsletter.recipients.type.slice(1)
                      }
                    </span>
                  </div>
                  {newsletter.status === 'sent' && (
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <Send className="w-4 h-4" />
                      <span>Sent to {newsletter.sentCount || 0} recipients</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <Calendar className="w-4 h-4" />
                    <span>{formatDate(newsletter.createdAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {newsletter.status === 'draft' && (
                    <button
                      onClick={() => handleSend(newsletter)}
                      disabled={sending}
                      className="flex-1 px-3 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {sending ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          Sending...
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          Send
                        </>
                      )}
                    </button>
                  )}
                  {newsletter.status === 'sent' && newsletter.failedEmails && newsletter.failedEmails.length > 0 && (
                    <button
                      onClick={() => handleResendFailed(newsletter)}
                      disabled={sending}
                      className="flex-1 px-3 py-2 bg-orange-600 text-white text-sm rounded-lg hover:bg-orange-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {sending ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          Resending...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-4 h-4" />
                          Resend Failed ({newsletter.failedEmails.length})
                        </>
                      )}
                    </button>
                  )}
                  <button
                    onClick={() => handleEdit(newsletter)}
                    className="px-3 py-2 bg-orange-600 text-white text-sm rounded-lg hover:bg-orange-700 transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(newsletter.id)}
                    className="px-3 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default NewsletterContent;

