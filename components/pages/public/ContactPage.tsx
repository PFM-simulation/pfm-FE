'use client';

import React, { useState, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ScrollAnimation } from '@/components/public-site/ScrollAnimation';
import { MapPin, Mail, Phone } from 'lucide-react';
import emailjs from '@emailjs/browser';
import { useLanguage } from '@/components/providers/LanguageProvider'; // 1. Import
import { getRequiredPublicEnv } from '@/lib/env';
import styles from './ContactPage/ContactPage.module.css';

type ContactField = 'from_name' | 'from_email' | 'subject' | 'message';

const CONTACT_FIELDS: ContactField[] = ['from_name', 'from_email', 'subject', 'message'];

const emailJsServiceId = getRequiredPublicEnv(
  'NEXT_PUBLIC_EMAILJS_SERVICE_ID',
  process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID,
);
const emailJsTemplateId = getRequiredPublicEnv(
  'NEXT_PUBLIC_EMAILJS_TEMPLATE_ID',
  process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID,
);
const emailJsPublicKey = getRequiredPublicEnv(
  'NEXT_PUBLIC_EMAILJS_PUBLIC_KEY',
  process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY,
);

export function ContactPage() {
  const { t, language } = useLanguage(); // 2. Hook 사용
  const form = useRef<HTMLFormElement>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState<'success' | 'error' | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ContactField, string>>>({});

  const clearFieldError = (field: ContactField) => {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const sendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setMessageTone(null);

    const formElement = e.currentTarget as HTMLFormElement;
    const formData = new FormData(formElement);
    const requiredMessage = language === 'ko' ? '필수 입력 항목입니다.' : 'This field is required.';
    const errors: Partial<Record<ContactField, string>> = {};

    CONTACT_FIELDS.forEach((field) => {
      if (!String(formData.get(field) ?? '').trim()) errors[field] = requiredMessage;
    });

    const email = String(formData.get('from_email') ?? '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.from_email = language === 'ko'
        ? '올바른 이메일 주소를 입력해 주세요.'
        : 'Enter a valid email address.';
    }

    const firstInvalidField = CONTACT_FIELDS.find((field) => errors[field]);
    if (firstInvalidField) {
      setFieldErrors(errors);
      setMessage(language === 'ko'
        ? '입력 내용을 확인해 주세요. 첫 번째 오류 항목으로 이동했습니다.'
        : 'Review the highlighted fields. Focus moved to the first error.');
      setMessageTone('error');
      requestAnimationFrame(() => {
        const field = formElement.elements.namedItem(firstInvalidField);
        if (field instanceof HTMLElement) field.focus();
      });
      return;
    }

    setFieldErrors({});
    setLoading(true);

    if (form.current) {
      emailjs.sendForm(
        emailJsServiceId,
        emailJsTemplateId,
        form.current,
        emailJsPublicKey
      )
      .then(() => {
          setMessage(t('contact.success')); // 3. 번역 적용
          setMessageTone('success');
          form.current?.reset();
      }, (error) => {
          setMessage(`${t('contact.fail')} ${error.text}`); // 3. 번역 적용
          setMessageTone('error');
      })
      .finally(() => {
          setLoading(false);
      });
    }
  };

  return (
    <div className="container px-4 sm:px-8 py-8 md:py-12 space-y-12">
      <ScrollAnimation>
        <div className="text-center space-y-4">
          <h1 className="text-3xl sm:text-4xl font-bold text-primary">{t('contact.header.title')}</h1>
          <p className="text-lg sm:text-xl text-muted-foreground">
            {t('contact.header.desc')}
          </p>
        </div>
      </ScrollAnimation>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12">
        {/* Left Side: Information & Map */}
        <ScrollAnimation delay={100} className="space-y-8">
          <Card className="elegant-shadow">
            <CardHeader>
              <CardTitle>{t('contact.info.title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-muted-foreground">
              <div className="flex items-start gap-4">
                <MapPin className="h-5 w-5 text-primary mt-1" />
                <div>
                  <h4 className="font-semibold text-foreground">{t('contact.info.location')}</h4>
                  <p>{t('contact.addr.dept')}</p>
                  <p>{t('contact.addr.building')}</p>
                  <p>{t('contact.addr.street')}</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <Mail className="h-5 w-5 text-primary mt-1" />
                <div>
                  <h4 className="font-semibold text-foreground">{t('contact.info.pi')}</h4>
                  <a href="mailto:pilryung.cha@kookmin.ac.kr" className="hover:text-primary">
                    cprdream@kookmin.ac.kr
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <Phone className="h-5 w-5 text-primary mt-1" />
                <div>
                  <h4 className="font-semibold text-foreground">{t('contact.info.phone')}</h4>
                  <p>+82-2-910-4656</p>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="elegant-shadow">
            <CardHeader>
              <CardTitle>{t('contact.map.title')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="aspect-video w-full overflow-hidden rounded-lg">
                <iframe
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3160.592360130202!2d126.9939111!3d37.611751800000015!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x357cbd1c2ede1e69%3A0xda831f42abef2d30!2z6rWt66-864yA7ZWZ6rWQIOqzte2Vmeq0gA!5e0!3m2!1sko!2skr!4v1758171361647!5m2!1sko!2skr" 
                  width="100%"
                  height="100%"
                  className={styles.mapFrame}
                  allowFullScreen={true}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  title={`${t('contact.map.title')} — Kookmin University CMSL`}
                ></iframe>
              </div>
            </CardContent>
          </Card>
        </ScrollAnimation>

        {/* Right Side: Contact Form */}
        <ScrollAnimation delay={200}>
          <Card className="elegant-shadow">
            <CardHeader>
              <CardTitle>{t('contact.form.title')}</CardTitle>
              <CardDescription>
                {t('contact.form.desc')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form ref={form} onSubmit={sendEmail} className="space-y-4" noValidate>
                <div className="space-y-2">
                  <Label htmlFor="contact-name">{t('contact.form.name')}</Label>
                  <Input
                    id="contact-name"
                    name="from_name"
                    autoComplete="name"
                    className="min-h-11"
                    aria-invalid={Boolean(fieldErrors.from_name)}
                    aria-describedby={fieldErrors.from_name ? 'contact-name-error' : undefined}
                    onInput={() => clearFieldError('from_name')}
                    required
                  />
                  {fieldErrors.from_name && (
                    <p id="contact-name-error" className="text-sm text-destructive">{fieldErrors.from_name}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contact-email">{t('contact.form.email')}</Label>
                  <Input
                    id="contact-email"
                    name="from_email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    className="min-h-11"
                    aria-invalid={Boolean(fieldErrors.from_email)}
                    aria-describedby={fieldErrors.from_email ? 'contact-email-error' : undefined}
                    onInput={() => clearFieldError('from_email')}
                    required
                  />
                  {fieldErrors.from_email && (
                    <p id="contact-email-error" className="text-sm text-destructive">{fieldErrors.from_email}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contact-subject">{t('contact.form.subject')}</Label>
                  <Input
                    id="contact-subject"
                    name="subject"
                    autoComplete="off"
                    className="min-h-11"
                    aria-invalid={Boolean(fieldErrors.subject)}
                    aria-describedby={fieldErrors.subject ? 'contact-subject-error' : undefined}
                    onInput={() => clearFieldError('subject')}
                    required
                  />
                  {fieldErrors.subject && (
                    <p id="contact-subject-error" className="text-sm text-destructive">{fieldErrors.subject}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contact-message">{t('contact.form.message')}</Label>
                  <Textarea
                    id="contact-message"
                    name="message"
                    autoComplete="off"
                    className="min-h-44"
                    rows={6}
                    aria-invalid={Boolean(fieldErrors.message)}
                    aria-describedby={fieldErrors.message ? 'contact-message-error' : undefined}
                    onInput={() => clearFieldError('message')}
                    required
                  />
                  {fieldErrors.message && (
                    <p id="contact-message-error" className="text-sm text-destructive">{fieldErrors.message}</p>
                  )}
                </div>

                <Button type="submit" className="min-h-11 w-full" disabled={loading}>
                  {loading ? t('contact.form.sending') : t('contact.form.send')}
                </Button>
                {message && (
                  <p
                    className={`pt-2 text-sm ${messageTone === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}
                    role={messageTone === 'error' ? 'alert' : 'status'}
                    aria-live={messageTone === 'error' ? 'assertive' : 'polite'}
                  >
                    {message}
                  </p>
                )}
              </form>
            </CardContent>
          </Card>
        </ScrollAnimation>
      </div>
    </div>
  );
}
