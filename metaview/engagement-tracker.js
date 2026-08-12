/**
 * MetaView — Engagement Tracker
 * Lightweight usage-analytics module (100% local, no external calls).
 * Tracks feature adoption, session patterns, and retention signals.
 */

const EngagementTracker = {
  STORAGE_KEY: 'metaview_engagement',

  async getData() {
    const result = await chrome.storage.local.get(this.STORAGE_KEY);
    return result[this.STORAGE_KEY] || {
      installDate: null,
      totalOpens: 0,
      totalScans: 0,
      sessionsPerDay: {},
      featureUsage: {
        scan: 0,
        tab_overview: 0,
        tab_opengraph: 0,
        tab_headings: 0,
        tab_images: 0,
        tab_technical: 0,
        tab_structured: 0,
        tab_history: 0,
        export_json: 0,
        export_markdown: 0,
        export_csv: 0,
        export_html: 0,
        settings_open: 0,
        clear_history: 0,
        keyboard_shortcut: 0,
        context_menu: 0,
        copy_meta: 0
      },
      streaks: {
        current: 0,
        longest: 0,
        lastActiveDate: null
      },
      milestones: {
        first_scan: false,
        tenth_scan: false,
        hundredth_scan: false,
        first_export: false,
        all_tabs_visited: false,
        power_user: false,
        week_streak: false,
        month_streak: false,
        hundred_opens: false
      }
    };
  },

  async save(data) {
    await chrome.storage.local.set({ [this.STORAGE_KEY]: data });
  },

  async trackOpen() {
    const data = await this.getData();

    if (!data.installDate) {
      data.installDate = new Date().toISOString();
    }

    data.totalOpens++;
    if (data.totalOpens >= 100) data.milestones.hundred_opens = true;

    const today = new Date().toISOString().split('T')[0];
    data.sessionsPerDay[today] = (data.sessionsPerDay[today] || 0) + 1;

    // Streak tracking
    if (data.streaks.lastActiveDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
      if (data.streaks.lastActiveDate === yesterday) {
        data.streaks.current++;
      } else if (data.streaks.lastActiveDate) {
        data.streaks.current = 1;
      } else {
        data.streaks.current = 1;
      }
      data.streaks.longest = Math.max(data.streaks.longest, data.streaks.current);
      data.streaks.lastActiveDate = today;
      if (data.streaks.current >= 7) data.milestones.week_streak = true;
      if (data.streaks.current >= 30) data.milestones.month_streak = true;
    }

    await this.save(data);
    return data;
  },

  async trackFeature(feature) {
    const data = await this.getData();

    if (data.featureUsage[feature] !== undefined) {
      data.featureUsage[feature]++;
    }

    if (feature === 'scan') {
      data.totalScans++;
      data.milestones.first_scan = true;
      if (data.totalScans >= 10) data.milestones.tenth_scan = true;
      if (data.totalScans >= 100) data.milestones.hundredth_scan = true;
    }

    if (feature.startsWith('export_')) {
      data.milestones.first_export = true;
    }

    // Check all tabs visited
    const tabFeatures = ['tab_overview', 'tab_opengraph', 'tab_headings', 'tab_images', 'tab_technical', 'tab_structured', 'tab_history'];
    if (tabFeatures.every(f => data.featureUsage[f] > 0)) {
      data.milestones.all_tabs_visited = true;
    }

    // Power user: 8+ distinct features used
    const featuresUsed = Object.values(data.featureUsage).filter(v => v > 0).length;
    if (featuresUsed >= 8) data.milestones.power_user = true;

    await this.save(data);
  },

  async getRetentionSummary() {
    const data = await this.getData();
    const installDate = data.installDate ? new Date(data.installDate) : new Date();
    const daysSinceInstall = Math.floor((Date.now() - installDate.getTime()) / 86400000);
    const activeDays = Object.keys(data.sessionsPerDay).length;

    return {
      daysSinceInstall,
      activeDays,
      retentionRate: daysSinceInstall > 0 ? Math.round((activeDays / daysSinceInstall) * 100) : 100,
      currentStreak: data.streaks.current,
      longestStreak: data.streaks.longest,
      avgSessionsPerDay: activeDays > 0 ? Math.round(data.totalOpens / activeDays * 10) / 10 : 0,
      totalScans: data.totalScans,
      milestones: data.milestones
    };
  }
};

if (typeof window !== 'undefined') {
  window.EngagementTracker = EngagementTracker;
}
