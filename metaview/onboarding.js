/**
 * MetaView — Onboarding Script
 * Handles onboarding page interactions and initial setup.
 */

document.addEventListener('DOMContentLoaded', () => {
  // Mark onboarding as completed
  chrome.storage.local.set({ metaview_onboarded: true });

  // Animate features on scroll
  const features = document.querySelectorAll('.ob-feature');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.opacity = '1';
        entry.target.style.transform = 'translateY(0)';
      }
    });
  }, { threshold: 0.1 });

  features.forEach((feature, i) => {
    feature.style.opacity = '0';
    feature.style.transform = 'translateY(20px)';
    feature.style.transition = `opacity 400ms ease ${i * 100}ms, transform 400ms ease ${i * 100}ms`;
    observer.observe(feature);
  });

  // Track onboarding completion
  if (typeof EngagementTracker !== 'undefined') {
    EngagementTracker.trackOpen();
  }
});
