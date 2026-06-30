'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

type Language = 'en' | 'ko';

interface LanguageContextType {
  language: Language;
  toggleLanguage: () => void;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const translations: Record<Language, Record<string, string>> = {
  en: {
    // Navigation
    'nav.home': 'Home',
    'nav.introduction': 'Introduction',
    'nav.people': 'People',
    'nav.professor': 'Professor',
    'nav.members': 'Members',
    'nav.alumni': 'Alumni',
    'nav.research': 'Research',
    'nav.publications': 'Publications',
    'nav.board': 'Board',
    'nav.news': 'Notices & News',
    'nav.gallery': 'Gallery',
    'nav.contact': 'Contact',
    'nav.simulation': 'PFM Calculation',
    'nav.pfm_tools': 'PFM Simulation',
    'nav.pfm_ai_chat': 'PFM AI Chat',
    'nav.login': 'Login',
    'nav.research.pfm': 'Real Scale PFM',
    'nav.research.films': 'Ferroelectric Films',
    'nav.research.biodegradable': 'Biodegradable Alloys',
    'mobile.navigation': 'Navigation',
    'mobile.switch_to_korean': 'Switch to Korean',
    'mobile.switch_to_english': 'Switch to English',

    'members.header.title': 'Our Team',
    'members.header.desc': 'Meet the talented researchers advancing computational materials science',

    'alumni.header.title': 'Alumni',
    'alumni.header.desc': 'Meet our distinguished graduates who are making an impact in their fields.',

    'publications.header.title': 'Publications',
    'publications.header.desc': 'Explore our research contributions to computational materials science.',

    'news.header.title': 'Notices & News',
    'news.header.desc': 'Stay updated with the latest news and announcements.',

    'gallery.header.title': 'Gallery',
    'gallery.header.desc': 'Explore our lab\'s activities and achievements.',

    // Home Page (Hero Section)
    'home.hero.title': 'Materials Science\n×\nComputational Thermodynamics',
    'home.hero.subtitle': 'We design predictable material systems based on microstructural physics,\ncontributing to innovation across various industries.',
    'home.hero.capabilities': 'Core Capabilities: Phase-Field (Multi-phase Multi-physics), CALPHAD, Data/Code Open, AI-based Optimization',
    'home.hero.join': 'Collaboration & Internship Recruitment',
    'home.btn.learn_more': 'Learn More',

    // Research Page Titles
    'research.casting': 'Real Scale PFM',
    'research.films': 'Ferroelectric Thin Films',
    'research.biodegradable': 'Biodegradable Mg-Zn Alloys',

    // Contact Page
    'contact.header.title': 'Contact Us',
    'contact.header.desc': 'Get in touch with our lab for collaborations, inquiries, or visits.',
    'contact.info.title': 'Laboratory Information',
    'contact.info.location': 'Location',
    'contact.info.pi': 'Principal Investigator',
    'contact.info.phone': 'Phone',
    'contact.map.title': 'Our Location on Map',
    'contact.form.title': 'Send us a Message',
    'contact.form.desc': 'Please fill out the form below and we will get back to you shortly.',
    'contact.form.name': 'Your Name',
    'contact.form.email': 'Your Email',
    'contact.form.subject': 'Subject',
    'contact.form.message': 'Your Message',
    'contact.form.send': 'Send Message',
    'contact.form.sending': 'Sending...',
    'contact.success': 'Message sent successfully!',
    'contact.fail': 'Failed to send message:',
    'contact.addr.dept': 'School of Materials Science & Engineering',
    'contact.addr.building': 'Kookmin University Engineering building Room 443',
    'contact.addr.street': '77 Jeongneung-ro, Seongbuk-gu, Seoul, 02707, Korea',

    // Simulation Page
    'sim.header.title': 'Multi-Physics Simulation Service',
    'sim.header.desc': 'Powered by Python on Google Colab',
    'sim.control.title': 'Simulation Control',
    'sim.tab.gs': 'Grain Shrinkage',
    'sim.tab.dg': 'Dendrite Growth',
    'sim.desc.gs': 'A 2D PFM model simulating the shrinkage of a circular grain.',
    'sim.desc.dg': 'A 2D PFM model simulating dendritic crystal growth.',
    'sim.label.grid': 'Grid Size',
    'sim.label.steps': 'Total Timesteps',
    'sim.label.interval': 'Output Interval',
    'sim.label.drive': 'Driving Force',
    'sim.label.symmetry': 'N-fold Symmetry',
    'sim.label.aniso': 'Anisotropy Magnitude',
    'sim.label.latent': 'Latent Heat Coef.',
    'sim.btn.start': 'Start Simulation',
    'sim.btn.running': 'Running...',
    'sim.result.title': 'Result',
    'sim.result.placeholder': 'Result will be displayed here',
    'sim.status.ready': 'Status: Ready. Please select a simulation type.',
    // Header & Footer
    'header.line1': 'Computational Materials',
    'header.line2': 'Science Laboratory',

    'footer.lab': 'Computational Materials Science Laboratory',
    'footer.dept': 'Dept. of Materials Science and Engineering',
    'footer.univ': 'Kookmin University',
    'footer.links': 'Quick Links',
    'footer.links.research': 'Research Areas',
    'footer.links.pubs': 'Publications',
    'footer.links.members': 'Team Members',
    'footer.links.contact': 'Contact Us',
    'footer.contact': 'Contact',
    'footer.address': '77 Jeongneung-ro, Seongbuk-gu, Seoul, 02707, Republic of Korea',
    'footer.rights': '© 2024 CMSL - Computational Materials Science Laboratory. All rights reserved.',
    // Common
    'logout': 'Log out',
    'common.loading': 'Loading...',
    'common.read_more': 'Read More',

    // PFM Workbench
    'pfm.workspace.default_title': 'PFM Simulation Workbench',
    'pfm.status.idle': 'Idle',
    'pfm.status.chatting': 'AI is analyzing the request...',
    'pfm.status.draft': 'Simulation parameters are being prepared',
    'pfm.status.submitting': 'Submitting job...',
    'pfm.status.queued': 'Simulation queued...',
    'pfm.status.running': 'Simulation running...',
    'pfm.status.completed': 'Simulation completed',
    'pfm.status.visualizing': 'Preparing visualization...',
    'pfm.status.ready': 'Visualization ready',
    'pfm.status.failed': 'Error occurred',
    'pfm.status.cancelled': 'Cancelled',
    'pfm.action.refresh': 'Refresh',
    'pfm.action.bug_report': 'Bug report',
    'pfm.action.open_bug_report_form': 'Open bug report Google Form in a new tab',
    'pfm.action.run': 'Run',
    'pfm.action.start_simulation': 'Start simulation',
    'pfm.action.review_parameters': 'Review parameters',
    'pfm.action.processing_request': 'Processing request',
    'pfm.action.stop_running_simulation': 'Stop simulation',
    'pfm.action.cancel_job': 'Cancel job',
    'pfm.action.cancel_submitted_job': 'Cancel submitted job',
    'pfm.action.cancel_queued_job': 'Cancel queued job',
    'pfm.action.job_not_cancellable': 'This job cannot be cancelled',
    'pfm.action.open_visualization': 'Open visualization',
    'pfm.action.close_visualization': 'Close visualization',
    'pfm.action.checking_visualization': 'Checking visualization availability',
    'pfm.action.visualization_check_failed': 'Could not check visualization availability',
    'pfm.action.no_completed_result': 'No completed result is available for visualization',
    'pfm.action.parameters': 'Parameters',
    'pfm.action.visualization': 'Visualization',
    'pfm.action.result': 'Result',
    'pfm.action.copy': 'Copy',
    'pfm.action.input': 'Input',
    'pfm.action.open': 'Open',
    'pfm.action.close': 'Close',
    'pfm.tab.chat': 'Chat',
    'pfm.tab.visualization': 'Visualization',
    'pfm.tab.result_explorer': 'Result Explorer',
    'pfm.layout.collapse_left': 'Collapse left panel',
    'pfm.layout.open_left': 'Open left panel',
    'pfm.layout.collapse_right': 'Collapse right panel',
    'pfm.layout.open_right': 'Open right panel',
    'pfm.layout.resize_left': 'Resize left panel',
    'pfm.layout.resize_right': 'Resize right panel',
    'pfm.layout.resize_height': 'Resize workbench height',
    'pfm.context.run': 'Run Context',
    'pfm.context.status': 'status',
    'pfm.context.simulation': 'simulation',
    'pfm.context.job': 'job',
    'pfm.context.result': 'result',
    'pfm.context.created': 'created',
    'pfm.context.none': 'none',
    'pfm.visualization.empty_title': 'No result selected for visualization.',
    'pfm.visualization.empty_desc': 'Open a completed result to display the VTK.js viewer.',
    'pfm.visualization.field': 'Field',
    'pfm.visualization.split_screen': 'Split view',
    'pfm.visualization.controlling': 'Controlling',
    'pfm.visualization.viewer_tools': 'Viewer tools',
    'pfm.visualization.tools_placeholder': 'Open a completed result to show colormap, range, probe, profile, stats, and export tools here.',
    'pfm.message.creating_session': 'Creating conversation session...',
    'pfm.message.parameters_ready': 'Parameters are ready. Review them, then start the simulation.',
    'pfm.message.parameters_saved': 'Parameters were saved. Review them, then start the simulation.',
    'pfm.message.manual_draft_created': 'Manual simulation draft was created.',
    'pfm.message.no_visualizable_fields': 'No visualizable result fields are available.',
    'pfm.message.visualization_prepare_failed': 'Visualization preparation failed',
    'pfm.chat.new_chat': 'New chat',
    'pfm.chat.title_required': 'Enter a title.',
    'pfm.chat.title_too_long': 'Title must be 200 characters or fewer.',
    'pfm.chat.session_title_label': 'Chat session title',
    'pfm.chat.save_title': 'Save title',
    'pfm.chat.cancel_title_edit': 'Cancel title edit',
    'pfm.chat.edit_session_title': 'Edit session title',
    'pfm.chat.edit_title_after_session': 'You can edit the title after creating a session',
    'pfm.chat.delete_session': 'Delete session',
    'pfm.chat.no_session_to_delete': 'No session to delete',
    'pfm.chat.greeting_prefix': 'Hello,',
    'pfm.chat.greeting_suffix': '! What simulation would you like to run today?',
    'pfm.chat.default_nickname': 'Researcher',
    'pfm.chat.assistant_pending': 'The chatbot is generating a response.',
    'pfm.chat.parameter_value_review_needed': 'Parameter value review is required',
    'pfm.chat.parameter_review_needed': 'Parameter review is required',
    'pfm.chat.missing_parameters': 'Missing parameters',
    'pfm.chat.llm_review_hint': 'Required fields are filled. Check whether the numeric ranges and parameter combination are physically valid.',
    'pfm.chat.parameter_panel_hint': 'Enter values directly in the parameter panel or apply defaults.',
    'pfm.chat.start_waiting': 'Waiting to start simulation',
    'pfm.chat.start_hint': 'After reviewing the parameters, start the run with the button below.',
    'pfm.chat.completed_title': 'Simulation completed!',
    'pfm.chat.completed_hint': 'Check the result in the 3D viewer. You can change fields, colormaps, and timesteps.',
    'pfm.chat.send_placeholder': 'Enter the alloy and conditions to simulate (for example, equiaxed solidification of Al-Si 7% alloy)',
    'pfm.chat.send_message': 'Send message',
    'pfm.example.1': 'Equiaxed solidification simulation for Al-Si 7% alloy',
    'pfm.example.2': 'Solidification simulation for Al-Mg 5% solid solution',
    'pfm.example.3': 'Precipitation-hardening alloy simulation for Al-Cu 4%',
    'pfm.example.4': 'Fe-Nd-B magnet alloy simulation',
  },
  ko: {
    // Navigation
    'nav.home': '홈',
    'nav.introduction': '연구실 소개',
    'nav.people': '구성원',
    'nav.professor': '지도교수',
    'nav.members': '연구원',
    'nav.alumni': '졸업생',
    'nav.research': '연구분야',
    'nav.publications': '논문성과',
    'nav.board': '게시판',
    'nav.news': '공지사항',
    'nav.gallery': '갤러리',
    'nav.contact': '문의하기',
    'nav.simulation': 'PFM 시뮬레이션',
    'nav.pfm_tools': 'PFM 시뮬레이션',
    'nav.pfm_ai_chat': 'PFM AI 채팅',
    'nav.login': '로그인',
    'nav.research.pfm': 'Real Scale PFM',
    'nav.research.films': '강유전체 박막 연구',
    'nav.research.biodegradable': '생분해성 합금',
    'mobile.navigation': '내비게이션',
    'mobile.switch_to_korean': '한국어로 전환',
    'mobile.switch_to_english': '영어로 전환',

    'members.header.title': '연구원 소개',
    'members.header.desc': '계산 재료 과학 연구를 선도하는 연구원들을 소개합니다.',

    'alumni.header.title': '졸업생',
    'alumni.header.desc': '각 분야에서 활약하고 있는 자랑스러운 졸업생들을 소개합니다.',

    'publications.header.title': '연구 논문',
    'publications.header.desc': '계산 재료 과학 분야의 연구 성과와 기여를 확인해보세요.',

    'news.header.title': '공지사항',
    'news.header.desc': '연구실의 최신 소식과 공지사항을 확인하세요.',

    'gallery.header.title': '갤러리',
    'gallery.header.desc': '연구실의 다양한 활동과 성과를 사진으로 만나보세요.',

    // Home Page
    'home.hero.title': '재료과학\n×\n계산열역학',
    'home.hero.subtitle': 'CMSL은 미세조직의 물리를 기반으로 예측 가능한 재료 시스템을 설계하여\n다양한 산업 분야의 혁신에 기여합니다.',
    'home.hero.capabilities': '핵심 역량: Phase-Field (다상 멀티피직스), CALPHAD, 데이터/코드 오픈소스, AI 기반 최적화',
    'home.hero.join': '공동 연구 및 인턴 연구원 모집 중',
    'home.btn.learn_more': '자세히 보기',

    // Research Page Titles
    'research.casting': 'Real Scale PFM',
    'research.films': '강유전체 박막 연구',
    'research.biodegradable': '생분해성 Mg-Zn 합금',

    // Contact Page
    'contact.header.title': '문의하기',
    'contact.header.desc': '연구 협력, 대학원 진학 문의 및 방문을 환영합니다.',
    'contact.info.title': '연구실 정보',
    'contact.info.location': '위치',
    'contact.info.pi': '지도교수',
    'contact.info.phone': '전화번호',
    'contact.map.title': '오시는 길',
    'contact.form.title': '메시지 보내기',
    'contact.form.desc': '아래 양식을 통해 문의사항을 보내주시면 확인 후 회신 드립니다.',
    'contact.form.name': '이름',
    'contact.form.email': '이메일',
    'contact.form.subject': '제목',
    'contact.form.message': '내용',
    'contact.form.send': '전송하기',
    'contact.form.sending': '전송 중...',
    'contact.success': '메시지가 성공적으로 전송되었습니다!',
    'contact.fail': '전송 실패:',

    'contact.addr.dept': '국민대학교 신소재공학부',
    'contact.addr.building': '공학관 443호',
    'contact.addr.street': '02707 서울특별시 성북구 정릉로 77',

    // Simulation Page
    'sim.header.title': '멀티피직스 시뮬레이션 서비스',
    'sim.header.desc': 'Google Colab 기반 Python 연산 엔진 구동',
    'sim.control.title': '시뮬레이션 제어',
    'sim.tab.gs': '결정립 수축',
    'sim.tab.dg': '수지상 성장',
    'sim.desc.gs': '원형 결정립의 수축 과정을 모사하는 2D PFM 모델입니다.',
    'sim.desc.dg': '수지상 결정 성장을 모사하는 2D PFM 모델입니다.',
    'sim.label.grid': '격자 크기',
    'sim.label.steps': '총 시간 스텝',
    'sim.label.interval': '출력 간격',
    'sim.label.drive': '구동력',
    'sim.label.symmetry': '대칭성 (N-fold)',
    'sim.label.aniso': '이방성 크기',
    'sim.label.latent': '잠열 계수',
    'sim.btn.start': '시뮬레이션 시작',
    'sim.btn.running': '실행 중...',
    'sim.result.title': '결과',
    'sim.result.placeholder': '결과 이미지가 여기에 표시됩니다.',
    'sim.status.ready': '상태: 준비됨. 시뮬레이션 타입을 선택하세요.',

    'header.line1': '국민대학교 신소재공학부',
    'header.line2': '계산재료과학 연구실',
    'footer.lab': '계산재료과학 연구실',
    'footer.dept': '국민대학교 신소재공학부',
    'footer.univ': ' ',
    'footer.links': '바로가기',
    'footer.links.research': '연구 분야',
    'footer.links.pubs': '논문 성과',
    'footer.links.members': '연구원 소개',
    'footer.links.contact': '문의하기',
    'footer.contact': '연락처',
    'footer.address': '02707 서울특별시 성북구 정릉로 77',
    'footer.rights': '© 2024 CMSL - Computational Materials Science Laboratory. All rights reserved.',
    // Common
    'logout': '로그아웃',
    'common.loading': '로딩 중...',
    'common.read_more': '더 보기',

    // PFM Workbench
    'pfm.workspace.default_title': 'PFM 시뮬레이션 워크벤치',
    'pfm.status.idle': '대기 중',
    'pfm.status.chatting': 'AI가 요청을 분석 중...',
    'pfm.status.draft': '시뮬레이션 파라미터 설정 중',
    'pfm.status.submitting': '실행 작업 제출 중...',
    'pfm.status.queued': '시뮬레이션 대기 중...',
    'pfm.status.running': '시뮬레이션 실행 중...',
    'pfm.status.completed': '시뮬레이션 완료',
    'pfm.status.visualizing': '시각화 세션 생성 중...',
    'pfm.status.ready': '시각화 준비 완료!',
    'pfm.status.failed': '오류 발생',
    'pfm.status.cancelled': '취소됨',
    'pfm.action.refresh': '새로고침',
    'pfm.action.bug_report': '버그 리포트',
    'pfm.action.open_bug_report_form': '새 탭에서 버그 리포트 Google Form 열기',
    'pfm.action.run': '실행',
    'pfm.action.start_simulation': '시뮬레이션 시작',
    'pfm.action.review_parameters': '파라미터 검토 필요',
    'pfm.action.processing_request': '요청 처리 중',
    'pfm.action.stop_running_simulation': '시뮬레이션 중단',
    'pfm.action.cancel_job': '작업 취소',
    'pfm.action.cancel_submitted_job': '제출된 작업 취소',
    'pfm.action.cancel_queued_job': '대기 중 작업 취소',
    'pfm.action.job_not_cancellable': '취소할 수 없는 작업입니다',
    'pfm.action.open_visualization': '시각화 열기',
    'pfm.action.close_visualization': '시각화 종료',
    'pfm.action.checking_visualization': '시각화 가능 여부 확인 중',
    'pfm.action.visualization_check_failed': '시각화 가능 여부를 확인하지 못했습니다',
    'pfm.action.no_completed_result': '완료된 결과가 없어 시각화를 열 수 없습니다',
    'pfm.action.parameters': '파라미터',
    'pfm.action.visualization': '시각화',
    'pfm.action.result': 'Result',
    'pfm.action.copy': '복사',
    'pfm.action.input': 'Input',
    'pfm.action.open': '열기',
    'pfm.action.close': '닫기',
    'pfm.tab.chat': '채팅창',
    'pfm.tab.visualization': '시각화',
    'pfm.tab.result_explorer': 'Result Explorer',
    'pfm.layout.collapse_left': '좌측 패널 접기',
    'pfm.layout.open_left': '좌측 패널 열기',
    'pfm.layout.collapse_right': '우측 패널 접기',
    'pfm.layout.open_right': '우측 패널 열기',
    'pfm.layout.resize_left': '좌측 패널 너비 조절',
    'pfm.layout.resize_right': '우측 패널 너비 조절',
    'pfm.layout.resize_height': '전체 워크벤치 높이 조절',
    'pfm.context.run': 'Run Context',
    'pfm.context.status': 'status',
    'pfm.context.simulation': 'simulation',
    'pfm.context.job': 'job',
    'pfm.context.result': 'result',
    'pfm.context.created': 'created',
    'pfm.context.none': 'none',
    'pfm.visualization.empty_title': '시각화할 결과가 선택되지 않았습니다.',
    'pfm.visualization.empty_desc': '완료된 result를 열면 VTK.js viewer가 표시됩니다.',
    'pfm.visualization.field': 'Field',
    'pfm.visualization.split_screen': '화면 분할',
    'pfm.visualization.controlling': '제어 중',
    'pfm.visualization.viewer_tools': 'Viewer tools',
    'pfm.visualization.tools_placeholder': '완료된 result를 열면 컬러맵, range, probe, profile, stats, export 도구가 여기에 표시됩니다.',
    'pfm.message.creating_session': '대화 세션 생성 중...',
    'pfm.message.parameters_ready': '파라미터가 준비되었습니다. 검토 후 시뮬레이션 시작 버튼을 눌러주세요.',
    'pfm.message.parameters_saved': '파라미터가 저장되었습니다. 검토 후 시뮬레이션 시작 버튼을 눌러주세요.',
    'pfm.message.manual_draft_created': '수동 시뮬레이션 초안을 생성했습니다.',
    'pfm.message.no_visualizable_fields': '시각화 가능한 결과 필드가 없습니다.',
    'pfm.message.visualization_prepare_failed': '시각화 준비 실패',
    'pfm.chat.new_chat': '새 채팅',
    'pfm.chat.title_required': '제목을 입력하세요.',
    'pfm.chat.title_too_long': '제목은 200자 이하로 입력하세요.',
    'pfm.chat.session_title_label': '채팅 세션 제목',
    'pfm.chat.save_title': '제목 저장',
    'pfm.chat.cancel_title_edit': '제목 편집 취소',
    'pfm.chat.edit_session_title': '세션 제목 편집',
    'pfm.chat.edit_title_after_session': '세션 생성 후 제목을 편집할 수 있습니다',
    'pfm.chat.delete_session': '세션 삭제',
    'pfm.chat.no_session_to_delete': '삭제할 세션이 없습니다',
    'pfm.chat.greeting_prefix': '안녕하세요,',
    'pfm.chat.greeting_suffix': '님! 오늘은 어떤 시뮬레이션을 실험하시고 싶으신가요?',
    'pfm.chat.default_nickname': '연구원',
    'pfm.chat.assistant_pending': '챗봇이 답변을 생성중입니다.',
    'pfm.chat.parameter_value_review_needed': '파라미터 값 검토가 필요합니다',
    'pfm.chat.parameter_review_needed': '파라미터 검토가 필요합니다',
    'pfm.chat.missing_parameters': '누락된 파라미터',
    'pfm.chat.llm_review_hint': '필수 항목은 채워졌습니다. 숫자 범위와 파라미터 조합이 물리적으로 타당한지 확인해주세요.',
    'pfm.chat.parameter_panel_hint': '파라미터 패널에서 값을 직접 입력하거나 기본값을 적용해주세요.',
    'pfm.chat.start_waiting': '시뮬레이션 시작 대기 중',
    'pfm.chat.start_hint': '파라미터 검토가 끝나면 아래 버튼으로 실행을 시작하세요.',
    'pfm.chat.completed_title': '시뮬레이션 완료!',
    'pfm.chat.completed_hint': '위의 3D 뷰어에서 결과를 확인하세요. 필드, 컬러맵, 타임스텝을 변경할 수 있습니다.',
    'pfm.chat.send_placeholder': '시뮬레이션할 합금과 조건을 입력하세요 (예: Al-Si 7% 합금 등축정 응고)',
    'pfm.chat.send_message': '메시지 전송',
    'pfm.example.1': 'Al-Si 7% 합금의 등축정 응고 시뮬레이션',
    'pfm.example.2': 'Al-Mg 5% 고용체 응고 시뮬레이션',
    'pfm.example.3': 'Al-Cu 4% 석출 경화 합금 시뮬레이션',
    'pfm.example.4': 'Fe-Nd-B 자석 합금 시뮬레이션',
  }
};

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>('en');

  useEffect(() => {
    // 클라이언트에서만 localStorage 접근
    const saved = localStorage.getItem('app-language');
    if (saved === 'en' || saved === 'ko') {
      setLanguage(saved);
    }
  }, []);

  const toggleLanguage = () => {
    const newLang = language === 'en' ? 'ko' : 'en';
    setLanguageValue(newLang);
  };

  const setLanguageValue = (lang: Language) => {
    setLanguage(lang);
    localStorage.setItem('app-language', lang);
  };

  const t = (key: string): string => {
    return translations[language][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, toggleLanguage, setLanguage: setLanguageValue, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
