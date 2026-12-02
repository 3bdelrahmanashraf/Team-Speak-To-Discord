/**
 * TS↔DC Bridge Dashboard - Modern Unique Design
 * Real-time dashboard with WebSocket support
 */

// ==========================================================================
// State Management
// ==========================================================================

const state = {
  connection: {
    status: 'disconnected',
    tsUsers: 0,
    dcUsers: 0,
    channels: 0,
    links: 0,
  },
  stats: {
    tsUsers: 0,
    dcUsers: 0,
    channels: 0,
    links: 0,
  },
  charts: {
    connection: null,
    latency: null,
  },
  ws: null,
  reconnectAttempts: 0,
  maxReconnectAttempts: 10,
  reconnectDelay: 1000,
  theme: 'dark',
};

// ==========================================================================
// DOM Elements
// ==========================================================================

const elements = {
  // Sidebar
  sidebar: document.getElementById('sidebar'),
  sidebarToggle: document.getElementById('sidebarToggle'),
  connectionStatus: document.getElementById('connectionStatus'),
  connectionText: document.getElementById('connectionText'),
  versionNumber: document.getElementById('versionNumber'),
  themeToggle: document.getElementById('themeToggle'),

  // Top bar
  pageTitle: document.getElementById('pageTitle'),
  searchInput: document.getElementById('searchInput'),
  notificationsBtn: document.getElementById('notificationsBtn'),
  notificationBadge: document.getElementById('notificationBadge'),
  userAvatarBtn: document.getElementById('userAvatarBtn'),
  userAvatar: document.getElementById('userAvatar'),
  userDropdown: document.getElementById('userDropdown'),
  dropdownAvatar: document.getElementById('dropdownAvatar'),
  dropdownUsername: document.getElementById('dropdownUsername'),
  dropdownRole: document.getElementById('dropdownRole'),
  userMenu: document.getElementById('userMenu'),
  userDropdown: document.getElementById('userDropdown'),
  logoutBtn: document.getElementById('logoutBtn'),

  // Stats
  statTsUsers: document.getElementById('stat-ts-users'),
  statDcUsers: document.getElementById('stat-dc-users'),
  statChannels: document.getElementById('stat-channels'),
  statLinks: document.getElementById('stat-links'),
  trendTsUsers: document.getElementById('trend-ts-users'),
  trendDcUsers: document.getElementById('trend-dc-users'),
  trendValueTs: document.getElementById('trend-value-ts'),
  trendValueDc: document.getElementById('trend-value-dc'),

  // Charts
  connectionChart: document.getElementById('connectionChart'),
  latencyChart: document.getElementById('latencyChart'),
  timeRange: document.getElementById('timeRange'),
  latencyRange: document.getElementById('latencyRange'),

  // Activity
  activityList: document.getElementById('activityList'),
  viewAllActivity: document.getElementById('viewAllActivity'),

  // Pages
  pages: document.querySelectorAll('.page'),

  // Navigation
  navLinks: document.querySelectorAll('.nav-link'),

  // Modals
  channelModal: document.getElementById('channelModal'),
  userModal: document.getElementById('userModal'),
  roleModal: document.getElementById('roleModal'),
  closeChannelModal: document.getElementById('closeChannelModal'),
  closeUserModal: document.getElementById('closeUserModal'),
  closeRoleModal: document.getElementById('closeRoleModal'),
  cancelChannelModal: document.getElementById('cancelChannelModal'),
  cancelUserModal: document.getElementById('cancelUserModal'),
  cancelRoleModal: document.getElementById('cancelRoleModal'),
  channelForm: document.getElementById('channelForm'),
  userForm: document.getElementById('userForm'),
  roleForm: document.getElementById('roleForm'),
  saveChannelBtn: document.getElementById('saveChannelBtn'),
  saveUserBtn: document.getElementById('saveUserBtn'),
  saveRoleBtn: document.getElementById('saveRoleBtn'),

  // Toast
  toastContainer: document.getElementById('toastContainer'),

  // Page content
  pageContent: document.getElementById('pageContent'),
};

// ==========================================================================
// Utility Functions
// ==========================================================================

const utils = {
  // Format number with commas
  formatNumber(num) {
    return new Intl.NumberFormat().format(num);
  },

  // Format timestamp
  formatTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;

    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
    return date.toLocaleDateString();
  },

  // Debounce function
  debounce(fn, delay) {
    let timeoutId;
    return (...args) => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => fn(...args), delay);
    };
  },

  // Generate unique ID
  generateId() {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  },

  // Format bytes
  formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  },

  // Format duration
  formatDuration(ms) {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    if (ms < 3600000) return `${(ms / 60000).toFixed(1)}m`;
    return `${(ms / 3600000).toFixed(1)}h`;
  },

  // Escape HTML
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },
};

// ==========================================================================
// Theme Management
// ==========================================================================

const themeManager = {
  init() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    this.setTheme(savedTheme);
    elements.themeToggle.addEventListener('click', () => this.toggleTheme());
  },

  setTheme(theme) {
    this.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
    this.updateThemeIcons();
  },

  toggleTheme() {
    this.setTheme(this.theme === 'dark' ? 'light' : 'dark');
  },

  updateThemeIcons() {
    const sunIcon = elements.themeToggle.querySelector('.sun-icon');
    const moonIcon = elements.themeToggle.querySelector('.moon-icon');

    if (this.theme === 'dark') {
      sunIcon.style.display = 'block';
      moonIcon.style.display = 'none';
    } else {
      sunIcon.style.display = 'none';
      moonIcon.style.display = 'block';
    }
  },
};

// ==========================================================================
// WebSocket Connection
// ==========================================================================

const wsManager = {
  connect() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      console.log('WebSocket connected');
      state.reconnectAttempts = 0;
      this.updateConnectionStatus('connected');
      this.requestInitialData();
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.handleMessage(data);
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error);
      }
    };

    this.ws.onclose = () => {
      console.log('WebSocket disconnected');
      this.updateConnectionStatus('disconnected');
      this.scheduleReconnect();
    };

    this.ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      this.updateConnectionStatus('error');
    };
  },

  updateConnectionStatus(status) {
    state.connection.status = status;
    const dot = elements.connectionStatus;
    const text = elements.connectionText;

    dot.className = 'status-dot';
    switch (status) {
      case 'connected':
        dot.classList.add('connected');
        text.textContent = 'Connected';
        break;
      case 'connecting':
        text.textContent = 'Connecting...';
        break;
      case 'error':
        text.textContent = 'Error';
        break;
      default:
        text.textContent = 'Disconnected';
    }
  },

  requestInitialData() {
    this.send({ type: 'request_state' });
  },

  send(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  },

  handleMessage(data) {
    switch (data.type) {
      case 'state':
        this.updateState(data.payload);
        break;
      case 'stats':
        this.updateStats(data.payload);
        break;
      case 'activity':
        this.addActivity(data.payload);
        break;
      case 'channels':
        this.updateChannels(data.payload);
        break;
      case 'users':
        this.updateUsers(data.payload);
        break;
      case 'roles':
        this.updateRoles(data.payload);
        break;
      case 'audit':
        this.updateAudit(data.payload);
        break;
      case 'metrics':
        this.updateMetrics(data.payload);
        break;
      case 'toast':
        this.showToast(data.payload);
        break;
      case 'broadcast':
        this.handleBroadcast(data.payload);
        break;
      default:
        console.log('Unknown message type:', data.type);
    }
  },

  updateState(payload) {
    // The server sends the bridge state as `state` (e.g. "connected"),
    // while the UI tracks the WebSocket connection as `status`.
    const next = { ...payload };
    if (next.state && !next.status) {
      next.status = next.state;
    }
    state.connection = { ...state.connection, ...next };
    this.renderConnectionState();
    this.updateStatsDisplay();
  },

  updateStats(payload) {
    state.stats = { ...state.stats, ...payload };
    this.updateStatsDisplay();
  },

  updateStatsDisplay() {
    elements.statTsUsers.textContent = utils.formatNumber(state.stats.tsUsers);
    elements.statDcUsers.textContent = utils.formatNumber(state.stats.dcUsers);
    elements.statChannels.textContent = utils.formatNumber(state.stats.channels);
    elements.statLinks.textContent = utils.formatNumber(state.stats.links);
  },

  renderConnectionState() {
    const status = state.connection.status;
    const dot = elements.connectionStatus;
    const text = elements.connectionText;

    elements.connectionStatus.className = 'status-dot';
    if (status === 'connected') {
      elements.connectionStatus.classList.add('connected');
      elements.connectionText.textContent = 'Connected';
    } else {
      elements.connectionText.textContent = status.charAt(0).toUpperCase() + status.slice(1);
    }
  },

  addActivity(payload) {
    const activity = document.createElement('div');
    activity.className = 'activity-item';
    activity.innerHTML = `
      <div class="activity-icon" style="background: ${this.getActivityColor(payload.type)}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
          ${this.getActivityIcon(payload.type)}
        </svg>
      </div>
      <div class="activity-content">
        <div class="activity-title">${utils.escapeHtml(payload.message)}</div>
        <div class="activity-meta">
          <span>${utils.formatTime(payload.timestamp)}</span>
          <span>${utils.escapeHtml(payload.source || '')}</span>
        </div>
      </div>
    `;

    const list = elements.activityList;
    list.insertBefore(activity, list.firstChild);

    // Remove empty state if present
    const empty = list.querySelector('.activity-empty');
    if (empty) empty.remove();

    // Limit to 50 items
    while (list.children.length > 50) {
      list.removeChild(list.lastChild);
    }
  },

  getActivityColor(type) {
    const colors = {
      message: 'rgba(88, 101, 242, 0.15)',
      join: 'rgba(34, 197, 94, 0.15)',
      leave: 'rgba(239, 68, 68, 0.15)',
      command: 'rgba(139, 92, 246, 0.15)',
      error: 'rgba(239, 68, 68, 0.15)',
      default: 'rgba(139, 92, 246, 0.15)',
    };
    return colors[type] || colors.default;
  },

  getActivityIcon(type) {
    const icons = {
      message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10"/>',
      join: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><path d="M22 3l-5 5"/>',
      leave: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
      command: '<path d="M8 2v16"/><path d="M8 2h16"/><path d="M8 10h16"/><path d="M8 14h16"/><path d="M8 22h16"/>',
      error: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
      default: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    };
    return icons[type] || icons.default;
  },

  scheduleReconnect() {
    if (state.reconnectAttempts >= state.maxReconnectAttempts) {
      console.log('Max reconnect attempts reached');
      this.updateConnectionStatus('error');
      return;
    }

    const delay = Math.min(1000 * Math.pow(2, state.reconnectAttempts), 30000);
    state.reconnectAttempts++;
    console.log(`Reconnecting in ${delay}ms (attempt ${state.reconnectAttempts})`);

    setTimeout(() => this.connect(), delay);
  },
};

// ==========================================================================
// Chart Management
// ==========================================================================

const charts = {
  connectionChart: null,
  latencyChart: null,

  init() {
    this.initConnectionChart();
    this.initLatencyChart();

    elements.timeRange.addEventListener('change', () => this.updateConnectionChart());
    elements.latencyRange.addEventListener('change', () => this.updateLatencyChart());
  },

  initConnectionChart() {
    const ctx = elements.connectionChart.getContext('2d');
    this.connectionChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: [],
        datasets: [
          {
            label: 'TeamSpeak Users',
            data: [],
            borderColor: '#0099E1',
            backgroundColor: 'rgba(0, 153, 225, 0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 0,
            borderWidth: 2,
          },
          {
            label: 'Discord Users',
            data: [],
            borderColor: '#5865F2',
            backgroundColor: 'rgba(88, 101, 242, 0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 0,
            borderWidth: 2,
          },
          {
            label: 'Mapped Channels',
            data: [],
            borderColor: '#8b5cf6',
            backgroundColor: 'rgba(139, 92, 246, 0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 0,
            borderWidth: 2,
            borderDash: [5, 5],
          },
        ],
      },
      options: this.getChartOptions('Connection Status (24h)'),
    });
  },

  initLatencyChart() {
    const ctx = elements.latencyChart.getContext('2d');
    this.latencyChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: [],
        datasets: [
          {
            label: 'Audio Latency (ms)',
            data: [],
            borderColor: '#f59e0b',
            backgroundColor: 'rgba(245, 158, 11, 0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 0,
            borderWidth: 2,
          },
          {
            label: 'Packet Loss (%)',
            data: [],
            borderColor: '#ef4444',
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 0,
            borderWidth: 2,
            yAxisID: 'y1',
          },
        ],
      },
      options: {
        ...this.getChartOptions('Audio Latency & Packet Loss'),
        scales: {
          y: {
            type: 'linear',
            position: 'left',
            title: { display: true, text: 'Latency (ms)' },
            min: 0,
          },
          y1: {
            type: 'linear',
            position: 'right',
            title: { display: true, text: 'Packet Loss (%)' },
            min: 0,
            max: 10,
            grid: { drawOnChartArea: false },
          },
        },
      },
    });
  },

  getChartOptions(title) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        title: {
          display: false,
        },
        legend: {
          position: 'top',
          align: 'start',
          labels: {
            usePointStyle: true,
            padding: 20,
            font: {
              family: 'Space Grotesk',
              size: 12,
            },
          },
        },
        tooltip: {
          backgroundColor: 'rgba(15, 23, 42, 0.95)',
          titleColor: '#f1f5f9',
          bodyColor: '#94a3b8',
          borderColor: 'rgba(148, 163, 184, 0.2)',
          borderWidth: 1,
          padding: 12,
          cornerRadius: 8,
          displayColors: true,
        },
      },
      scales: {
        x: {
          grid: {
            color: 'rgba(148, 163, 184, 0.1)',
          },
          ticks: {
            color: '#64748b',
            font: { family: 'JetBrains Mono', size: 11 },
            maxTicksLimit: 10,
          },
        },
        y: {
          grid: {
            color: 'rgba(148, 163, 184, 0.1)',
          },
          ticks: {
            color: '#64748b',
            font: { family: 'JetBrains Mono', size: 11 },
          },
          min: 0,
        },
      },
      elements: {
        point: {
          radius: 0,
          hoverRadius: 6,
        },
      },
    };
  },

  updateConnectionChart() {
    const range = elements.timeRange.value;
    // Fetch data from API
    this.fetchChartData('connection', range);
  },

  updateLatencyChart() {
    const range = elements.latencyRange.value;
    this.fetchChartData('latency', range);
  },

  async fetchChartData(type, range) {
    try {
      const response = await fetch(`/api/metrics/${type}?range=${range}`);
      const data = await response.json();

      if (type === 'connection') {
        this.updateConnectionChartData(data);
      } else if (type === 'latency') {
        this.updateLatencyChartData(data);
      }
    } catch (error) {
      console.error('Failed to fetch chart data:', error);
    }
  },

  updateConnectionChartData(data) {
    if (!this.connectionChart) return;

    this.connectionChart.data.labels = data.labels;
    this.connectionChart.data.datasets[0].data = data.tsUsers;
    this.connectionChart.data.datasets[1].data = data.dcUsers;
    this.connectionChart.data.datasets[2].data = data.channels;
    this.connectionChart.update('none');
  },

  updateLatencyChartData(data) {
    if (!this.latencyChart) return;

    this.latencyChart.data.labels = data.labels;
    this.latencyChart.data.datasets[0].data = data.latency;
    this.latencyChart.data.datasets[1].data = data.packetLoss;
    this.latencyChart.update('none');
  },
};

// ==========================================================================
// UI Management
// ==========================================================================

const ui = {
  init() {
    this.bindEvents();
    this.loadTheme();
    this.setupSidebar();
    this.setupModals();
    this.setupToasts();
    this.setupNavigation();
    const initialPage = this.getInitialPage();
    this.loadPage(initialPage);
    this.updateActiveNav(initialPage);
  },

  getInitialPage() {
    const segment = window.location.pathname.split('/')[2];
    const validPages = ['overview', 'channels', 'users', 'roles', 'audit', 'settings'];
    return validPages.includes(segment) ? segment : 'overview';
  },

  bindEvents() {
    // Sidebar toggle
    elements.sidebarToggle.addEventListener('click', () => this.toggleSidebar());

    // Theme toggle
    elements.themeToggle.addEventListener('click', () => themeManager.toggleTheme());

    // Navigation links
    elements.navLinks.forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const page = link.dataset.page;
        this.loadPage(page);
        this.updateActiveNav(page);
      });
    });

    // Modal close buttons
    elements.closeChannelModal.addEventListener('click', () => this.closeModal('channelModal'));
    elements.closeUserModal.addEventListener('click', () => this.closeModal('userModal'));
    elements.closeRoleModal.addEventListener('click', () => this.closeModal('roleModal'));
    elements.cancelChannelModal.addEventListener('click', () => this.closeModal('channelModal'));
    elements.cancelUserModal.addEventListener('click', () => this.closeModal('userModal'));
    elements.cancelRoleModal.addEventListener('click', () => this.closeModal('roleModal'));

    // Form submissions
    elements.channelForm.addEventListener('submit', (e) => this.handleChannelSubmit(e));
    elements.userForm.addEventListener('submit', (e) => this.handleUserSubmit(e));
    elements.roleForm.addEventListener('submit', (e) => this.handleRoleSubmit(e));

    // Channel type change - toggle multi-select for text channels
    const channelTypeSelect = document.getElementById('channelType');
    const dcChannelSelect = document.getElementById('dcChannelSelect');
    const dcChannelHint = document.getElementById('dcChannelHint');
    if (channelTypeSelect && dcChannelSelect) {
      channelTypeSelect.addEventListener('change', () => {
        const isText = channelTypeSelect.value === 'text' || channelTypeSelect.value === 'both';
        dcChannelSelect.multiple = isText;
        if (dcChannelHint) {
          dcChannelHint.style.display = isText ? 'block' : 'none';
        }
        // If switching to voice, deselect all but first
        if (!isText && dcChannelSelect.selectedOptions.length > 1) {
          Array.from(dcChannelSelect.options).forEach((opt, i) => {
            opt.selected = i === 0;
          });
        }
      });
      // Trigger initial
      channelTypeSelect.dispatchEvent(new Event('change'));
    }

    // Modal close on overlay click
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          this.closeModal(overlay.id);
        }
      });
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeAllModals();
      }
      if (e.key === 'b' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        this.toggleSidebar();
      }
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        elements.searchInput.focus();
      }
    });

    // Close dropdowns on outside click
    document.addEventListener('click', (e) => {
      if (!elements.userMenu.contains(e.target)) {
        elements.userDropdown.classList.add('hidden');
      }
      if (!elements.notificationsBtn.contains(e.target)) {
        // Notification dropdown handling would go here
      }
    });

    // User menu toggle
    elements.userAvatarBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      elements.userDropdown.classList.toggle('hidden');
    });

    // Logout
    elements.logoutBtn.addEventListener('click', () => this.handleLogout());

    // Logout button in dropdown
    elements.logoutBtn.addEventListener('click', () => this.handleLogout());

    // Mobile sidebar overlay
    const overlay = document.createElement('div');
    overlay.className = 'sidebar-overlay';
    document.body.appendChild(overlay);
    overlay.addEventListener('click', () => this.closeSidebar());
  },

  setupSidebar() {
    // Check if mobile
    if (window.innerWidth <= 1024) {
      elements.sidebar.classList.remove('open');
    }
  },

  setupModals() {
    // Modal close on escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeAllModals();
      }
    });
  },

  setupToasts() {
    // Toast container already exists
  },

  setupNavigation() {
    // Already handled in bindEvents
  },

  loadTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    themeManager.setTheme(savedTheme);
  },

  toggleSidebar() {
    elements.sidebar.classList.toggle('open');
    const overlay = document.querySelector('.sidebar-overlay');
    if (overlay) {
      overlay.classList.toggle('visible');
    }
  },

  closeSidebar() {
    elements.sidebar.classList.remove('open');
    const overlay = document.querySelector('.sidebar-overlay');
    if (overlay) {
      overlay.classList.remove('visible');
    }
  },

  loadPage(page) {
    // Hide all pages
    elements.pages.forEach(page => page.classList.add('hidden'));

    // Show selected page
    const pageElement = document.getElementById(`page-${page}`);
    if (pageElement) {
      pageElement.classList.remove('hidden');
    }

    // Update page title
    const titles = {
      overview: 'Overview',
      channels: 'Channel Mappings',
      users: 'Linked Users',
      roles: 'Role Mappings',
      audit: 'Audit Log',
      settings: 'Settings',
    };
    elements.pageTitle.textContent = titles[page] || 'Dashboard';

    // Load page-specific data
    switch (page) {
      case 'overview':
        this.loadOverviewData();
        break;
      case 'channels':
        this.loadChannelsData();
        break;
      case 'users':
        this.loadUsersData();
        break;
      case 'roles':
        this.loadRolesData();
        break;
      case 'audit':
        this.loadAuditData();
        break;
      case 'settings':
        this.loadSettingsData();
        break;
    }

    // Update URL without reload
    history.pushState({ page }, '', `/dashboard${page === 'overview' ? '' : '/' + page}`);
  },

  updateActiveNav(page) {
    elements.navLinks.forEach(link => {
      link.classList.toggle('active', link.dataset.page === page);
    });
  },

  // Page data loading
  async loadOverviewData() {
    try {
      const response = await fetch('/api/bridge/status');
      const data = await response.json();
      wsManager.updateState(data);
      wsManager.updateStats({
        tsUsers: data.tsUsers || 0,
        dcUsers: data.dcUsers || 0,
        channels: data.channels || 0,
        links: data.users || 0,
      });
    } catch (error) {
      console.error('Failed to load overview data:', error);
    }
  },

  async loadChannelsData() {
    try {
      const response = await fetch('/api/channels');
      const data = await response.json();
      this.renderChannels(data);
    } catch (error) {
      console.error('Failed to load channels:', error);
    }
  },

  async loadUsersData() {
    try {
      const response = await fetch('/api/users');
      const data = await response.json();
      this.renderUsers(data);
    } catch (error) {
      console.error('Failed to load users:', error);
    }
  },

  async loadRolesData() {
    try {
      const response = await fetch('/api/roles');
      const data = await response.json();
      this.renderRoles(data);
    } catch (error) {
      console.error('Failed to load roles:', error);
    }
  },

  async loadAuditData() {
    try {
      const response = await fetch('/api/audit');
      const data = await response.json();
      this.renderAudit(data);
    } catch (error) {
      console.error('Failed to load audit:', error);
    }
  },

  async loadSettingsData() {
    try {
      const response = await fetch('/api/config');
      const data = await response.json();
      this.populateSettings(data);
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  },

  populateSettings(data) {
    // Discord
    const guildIdEl = document.getElementById('guildId');
    const botTokenEl = document.getElementById('botToken');
    if (guildIdEl) guildIdEl.value = data.discord?.guildId || '';
    if (botTokenEl) botTokenEl.value = data.discord?.token ? '••••••••' : '';

    // TeamSpeak
    const tsHostEl = document.getElementById('tsHost');
    const tsPortEl = document.getElementById('tsPort');
    if (tsHostEl) tsHostEl.value = data.teamspeak?.host || '';
    if (tsPortEl) tsPortEl.value = data.teamspeak?.queryPort || 10011;

    // Audio
    const audioQualityEl = document.getElementById('audioQuality');
    if (audioQualityEl) audioQualityEl.value = data.audio?.quality || 'high';

    // Bridge settings
    const autoReconnectEl = document.getElementById('autoReconnect');
    if (autoReconnectEl) autoReconnectEl.checked = data.bridge?.reconnectInterval > 0;

    const autoLinkEl = document.getElementById('autoLink');
    if (autoLinkEl) autoLinkEl.checked = data.user?.autoLinkOnJoin !== false;

    const syncNicknamesEl = document.getElementById('syncNicknames');
    if (syncNicknamesEl) syncNicknamesEl.checked = data.user?.nicknameSync !== false;

    const richPresenceEl = document.getElementById('richPresence');
    if (richPresenceEl) richPresenceEl.checked = data.bridge?.richPresenceEnabled !== false;

    // Audio settings
    const vadEnabledEl = document.getElementById('vadEnabled');
    if (vadEnabledEl) vadEnabledEl.checked = data.audio?.vadEnabled !== false;

    const noiseSuppressionEl = document.getElementById('noiseSuppression');
    if (noiseSuppressionEl) noiseSuppressionEl.checked = data.audio?.noiseSuppressionEnabled !== false;

    // Add event listeners for settings form
    this.setupSettingsListeners();
  },

  setupSettingsListeners() {
    // Audio quality
    const audioQualityEl = document.getElementById('audioQuality');
    if (audioQualityEl) {
      audioQualityEl.addEventListener('change', () => this.saveSetting('audio.quality', audioQualityEl.value));
    }

    // Audio toggles
    const vadEnabledEl = document.getElementById('vadEnabled');
    if (vadEnabledEl) {
      vadEnabledEl.addEventListener('change', () => this.saveSetting('audio.vadEnabled', vadEnabledEl.checked));
    }

    const noiseSuppressionEl = document.getElementById('noiseSuppression');
    if (noiseSuppressionEl) {
      noiseSuppressionEl.addEventListener('change', () => this.saveSetting('audio.noiseSuppressionEnabled', noiseSuppressionEl.checked));
    }

    // Bridge settings
    const autoReconnectEl = document.getElementById('autoReconnect');
    if (autoReconnectEl) {
      autoReconnectEl.addEventListener('change', () => this.saveSetting('bridge.reconnectInterval', autoReconnectEl.checked ? 5000 : 0));
    }

    const autoLinkEl = document.getElementById('autoLink');
    if (autoLinkEl) {
      autoLinkEl.addEventListener('change', () => this.saveSetting('user.autoLinkOnJoin', autoLinkEl.checked));
    }

    const syncNicknamesEl = document.getElementById('syncNicknames');
    if (syncNicknamesEl) {
      syncNicknamesEl.addEventListener('change', () => this.saveSetting('user.nicknameSync', syncNicknamesEl.checked));
    }

    const richPresenceEl = document.getElementById('richPresence');
    if (richPresenceEl) {
      richPresenceEl.addEventListener('change', () => this.saveSetting('bridge.richPresenceEnabled', richPresenceEl.checked));
    }
  },

  async saveSetting(path, value) {
    try {
      const response = await fetch('/api/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ [path]: value }),
      });

      const result = await response.json();
      if (result.success) {
        this.showToast(`Setting saved: ${path}`, 'success');
      } else {
        this.showToast(`Failed to save: ${result.error}`, 'error');
      }
    } catch (error) {
      console.error('Failed to save setting:', error);
      this.showToast('Failed to save setting', 'error');
    }
  },

  async saveAllSettings() {
    // Collect all form values and save
    const updates = {};

    // Discord
    const guildIdEl = document.getElementById('guildId');
    if (guildIdEl && guildIdEl.value) updates['discord.guildId'] = guildIdEl.value;

    // TeamSpeak
    const tsHostEl = document.getElementById('tsHost');
    if (tsHostEl && tsHostEl.value) updates['teamspeak.host'] = tsHostEl.value;

    const tsPortEl = document.getElementById('tsPort');
    if (tsPortEl && tsPortEl.value) updates['teamspeak.queryPort'] = parseInt(tsPortEl.value, 10);

    // Audio
    const audioQualityEl = document.getElementById('audioQuality');
    if (audioQualityEl) updates['audio.quality'] = audioQualityEl.value;

    // Bridge
    const autoReconnectEl = document.getElementById('autoReconnect');
    if (autoReconnectEl) updates['bridge.reconnectInterval'] = autoReconnectEl.checked ? 5000 : 0;

    const autoLinkEl = document.getElementById('autoLink');
    if (autoLinkEl) updates['user.autoLinkOnJoin'] = autoLinkEl.checked;

    const syncNicknamesEl = document.getElementById('syncNicknames');
    if (syncNicknamesEl) updates['user.nicknameSync'] = syncNicknamesEl.checked;

    const richPresenceEl = document.getElementById('richPresence');
    if (richPresenceEl) updates['bridge.richPresenceEnabled'] = richPresenceEl.checked;

    // Audio settings
    const vadEnabled = document.getElementById('vadEnabled');
    if (vadEnabled) updates['audio.vadEnabled'] = vadEnabled.checked;

    const noiseSuppression = document.getElementById('noiseSuppression');
    if (noiseSuppression) updates['audio.noiseSuppressionEnabled'] = noiseSuppression.checked;

    try {
      const response = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });

      const result = await response.json();
      if (result.success) {
        this.showToast('All settings saved successfully', 'success');
      } else {
        this.showToast(`Failed to save: ${result.error}`, 'error');
      }
    } catch (error) {
      console.error('Failed to save settings:', error);
      this.showToast('Failed to save settings', 'error');
    }
  },

  renderChannels(data) {
    const tbody = document.getElementById('channelsTableBody');
    tbody.innerHTML = '';

    if (!data || data.length === 0) {
      tbody.innerHTML = `
        <tr class="empty-row">
          <td colspan="7" class="empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <rect x="3" y="3" width="7" height="7" rx="1"/>
              <rect x="14" y="3" width="7" height="7" rx="1"/>
              <rect x="3" y="14" width="7" height="7" rx="1"/>
              <rect x="14" y="14" width="7" height="7" rx="1"/>
            </svg>
            <p>No channel mappings configured</p>
            <button class="btn btn-primary btn-sm" id="addFirstChannel">Create First Mapping</button>
          </td>
        </tr>
      `;
      return;
    }

    // Populate with data
  },

  renderUsers(data) {
    const tbody = document.getElementById('usersTableBody');
    tbody.innerHTML = '';

    if (!data || data.length === 0) {
      // Empty state
      return;
    }

    // Populate with data
  },

  renderRoles(data) {
    // Implementation
  },

  renderAudit(data) {
    // Implementation
  },

  // Modal Management
  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      // Focus first input
      const firstInput = modal.querySelector('input, select, textarea');
      if (firstInput) {
        setTimeout(() => firstInput.focus(), 100);
      }
    }
  },

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('hidden');
      document.body.style.overflow = '';
      // Reset form
      const form = modal.querySelector('form');
      if (form) form.reset();
    }
  },

  closeAllModals() {
    document.querySelectorAll('.modal-overlay').forEach(modal => {
      modal.classList.add('hidden');
    });
    document.body.style.overflow = '';
  },

  // Toast Notifications
  showToast(message, type = 'info', title = '') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
        ${this.getToastIcon(type)}
      </svg>
      <div class="toast-content">
        ${title ? `<div class="toast-title">${utils.escapeHtml(title)}</div>` : ''}
        <div class="toast-message">${utils.escapeHtml(message)}</div>
      </div>
      <button class="toast-close" aria-label="Close">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
          <line x1="18" y1="6" x2="6" y2="18"/>
          <line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </div>
    `;

    elements.toastContainer.appendChild(toast);

    // Auto-remove after 5 seconds
    setTimeout(() => {
      toast.style.animation = 'slideIn 0.3s cubic-bezier(0.4, 0, 0.2, 1) reverse';
      setTimeout(() => toast.remove(), 300);
    }, 5000);

    // Close button
    toast.querySelector('.toast-close').addEventListener('click', () => {
      toast.style.animation = 'slideIn 0.3s cubic-bezier(0.4, 0, 0.2, 1) reverse';
      setTimeout(() => toast.remove(), 300);
    });
  },

  getToastIcon(type) {
    const icons = {
      success: '<polyline points="20 6 9 17 4 12"/>',
      error: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
      warning: '<path d="M10.29 3.81L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.73 3.81a2 2 0 0 0-3.72 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12" y2="17"/>',
      info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="8"/>',
    };
    return icons[type] || icons.info;
  },

  handleLogout() {
    fetch('/auth/logout', { method: 'POST' })
      .then(() => {
        window.location.href = '/';
      })
      .catch(() => {
        window.location.href = '/';
      });
  },

  // Modal handlers
  handleChannelSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const formData = new FormData(form);

    const tsChannelId = formData.get('tsChannelSelect');
    const channelType = formData.get('channelType');
    const syncMessages = formData.get('syncMessages') === 'on';
    const syncUsers = formData.get('syncUsers') === 'on';
    const syncPermissions = formData.get('syncPermissions') === 'on';
    const threadPrefix = formData.get('threadPrefix');

    // Get selected Discord channels (multiple for text)
    const dcChannelSelect = document.getElementById('dcChannelSelect');
    const discordChannelIds = Array.from(dcChannelSelect.selectedOptions).map(opt => opt.value);

    if (!tsChannelId) {
      this.showToast('Please select a TeamSpeak channel', 'error');
      return;
    }
    if (discordChannelIds.length === 0) {
      this.showToast('Please select at least one Discord channel', 'error');
      return;
    }

    // For voice type, only allow single channel
    if (channelType === 'voice' && discordChannelIds.length > 1) {
      this.showToast('Voice channels only support single Discord channel', 'error');
      return;
    }

    const payload = {
      tsChannelId,
      discordChannelIds,
      type: channelType,
      syncMessages,
      syncUsers,
      syncPermissions,
      threadNamePrefix: threadPrefix,
    };

    fetch('/api/channels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          this.closeModal('channelModal');
          this.showToast('Channel mapping created', 'success');
          this.loadChannelsData();
        } else {
          this.showToast(`Failed: ${data.error}`, 'error');
        }
      })
      .catch(err => {
        console.error('Failed to create channel mapping:', err);
        this.showToast('Failed to create channel mapping', 'error');
      });
  },

  handleUserSubmit(e) {
    e.preventDefault();
    this.closeModal('userModal');
    this.showToast('User linked successfully', 'success');
  },

  handleRoleSubmit(e) {
    e.preventDefault();
    this.closeModal('roleModal');
    this.showToast('Role mapping created', 'success');
  },

};

// ==========================================================================
// Initialization
// ==========================================================================

document.addEventListener('DOMContentLoaded', async () => {
  // Initialize theme first
  themeManager.init();

  // Initialize UI
  ui.init();

  // Initialize charts
  charts.init();

  // Connect WebSocket
  wsManager.connect();

  // Handle browser back/forward
  window.addEventListener('popstate', (e) => {
    if (e.state && e.state.page) {
      ui.loadPage(e.state.page);
    }
  });

  // Periodic cleanup
  setInterval(() => {
    // Cleanup old toasts
    const toasts = document.querySelectorAll('.toast');
    toasts.forEach(toast => {
      if (Date.now() - toast.dataset.timestamp > 300000) {
        toast.remove();
      }
    });
  }, 60000);

  console.log('TS↔DC Bridge Dashboard initialized');
});

// Export for global access
window.ui = ui;
window.wsManager = wsManager;
window.charts = charts;
window.themeManager = themeManager;
window.utils = utils;