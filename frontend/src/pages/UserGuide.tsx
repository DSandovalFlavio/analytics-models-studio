import {
  LayoutDashboard, Briefcase, History, Network, BookOpen,
  Settings, Monitor, Play, Search, Filter, Eye, Download,
  Command, Zap
} from 'lucide-react';

const sections = [
  {
    id: 'overview',
    title: 'Dashboard',
    icon: <LayoutDashboard size={20} />,
    content: (
      <>
        <p>
          The <strong>Dashboard</strong> is your command center. It provides a real-time snapshot of your dbt pipeline health 
          and operational metrics at a glance.
        </p>
        <h4>Key Components</h4>
        <ul>
          <li><strong>Stat Cards</strong> — Show active jobs, 24h execution count, success rate, and error count. Click any card to navigate to the relevant section.</li>
          <li><strong>Git Status Bar</strong> — Displays your current branch, latest commit SHA, message, and whether you're ahead/behind the remote.</li>
          <li><strong>Execution Trend (14 days)</strong> — A stacked area chart showing daily success vs error runs over the past two weeks.</li>
          <li><strong>7-Day Health Gauge</strong> — A radial gauge showing your pipeline success rate for the past week.</li>
          <li><strong>Execution Volume</strong> — A lightweight area chart showing total run volume per day.</li>
          <li><strong>Recent Executions</strong> — A table of the latest 10 runs with status badges, duration, and model counts.</li>
        </ul>
        <h4>Tips</h4>
        <ul>
          <li>Data refreshes automatically every 15–20 seconds.</li>
          <li>Click "View All →" on the executions table to see the full history with filters.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'jobs',
    title: 'Jobs',
    icon: <Briefcase size={20} />,
    content: (
      <>
        <p>
          <strong>Jobs</strong> represent your scheduled dbt pipeline tasks. Each Job defines what dbt command to run, 
          when to run it, and from which Git branch to pull the code.
        </p>
        <h4>Creating a Job</h4>
        <ol>
          <li>Click <strong>"+ New Job"</strong> in the header.</li>
          <li>Fill in <strong>Basic Information</strong>: Name and optional description.</li>
          <li>Configure the <strong>dbt Command</strong>: Choose between <code>dbt run</code>, <code>dbt test</code>, <code>dbt build</code>, etc. Optionally set <code>--select</code> and <code>--exclude</code> model selectors.</li>
          <li>Set the <strong>Schedule</strong>: Either pick a preset (e.g. "Daily at 2 AM") or write a custom Cron expression.</li>
          <li>Configure <strong>Git</strong>: Choose the branch and enable auto-pull before execution.</li>
          <li>Set <strong>Options</strong>: Timeout and active/inactive toggle.</li>
        </ol>
        <h4>Job Actions</h4>
        <ul>
          <li><Play size={14} style={{verticalAlign:'middle'}} /> <strong>Run Now</strong> — Immediately triggers the job regardless of schedule.</li>
          <li><strong>Edit</strong> — Modify any configuration.</li>
          <li><strong>Duplicate</strong> — Clone the job with a new name.</li>
          <li><strong>Delete</strong> — Soft-deletes the job (execution history is preserved).</li>
        </ul>
        <h4>Tips</h4>
        <ul>
          <li>The green dot indicates an <strong>active</strong> job; gray means <strong>paused</strong>.</li>
          <li>Use model selectors like <code>tag:daily</code> or <code>+my_model+</code> for fine-grained control.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'executions',
    title: 'Executions',
    icon: <History size={20} />,
    content: (
      <>
        <p>
          The <strong>Executions</strong> page is your audit trail. Every run of every job is logged here with full 
          traceability: status, timing, Git commit, and model-level results.
        </p>
        <h4>Dashboard Section</h4>
        <ul>
          <li><strong>Next Scheduled Runs</strong> — Shows upcoming job execution times with relative countdown.</li>
          <li><strong>Job Health (Airflow Blocks)</strong> — Each job shows its last 5 run statuses as colored squares: green=success, red=error, blue=running, gray=pending.</li>
        </ul>
        <h4>Execution Detail</h4>
        <p>Click any execution row to access three tabs:</p>
        <ul>
          <li><strong>Summary</strong> — Duration, trigger type (manual/scheduled), Git commit SHA, author, and model count breakdown.</li>
          <li><strong>Models</strong> — Table showing each model's status (pass/fail/skip), execution time, and rows affected.</li>
          <li><strong>Log</strong> — Full dbt CLI output. For running executions, this streams in <strong>real-time via WebSocket</strong>.</li>
        </ul>
        <h4>Filtering</h4>
        <ul>
          <li>Use the status dropdown to filter by <code>success</code>, <code>error</code>, <code>running</code>, or <code>cancelled</code>.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'lineage',
    title: 'Lineage',
    icon: <Network size={20} />,
    content: (
      <>
        <p>
          The <strong>Lineage</strong> page renders your entire dbt project as an interactive Directed Acyclic Graph (DAG). 
          It visualizes how models, sources, seeds, snapshots, tests, and exposures are connected.
        </p>
        <h4>Controls</h4>
        <ul>
          <li><Filter size={14} style={{verticalAlign:'middle'}} /> <strong>Type Filters</strong> — Toggle visibility of each resource type (model, source, seed, snapshot, test, exposure, metric).</li>
          <li><strong>Tag Filters</strong> — Filter the graph to show only nodes with specific dbt tags.</li>
          <li><Search size={14} style={{verticalAlign:'middle'}} /> <strong>Search</strong> — Find and center on a specific model by name.</li>
          <li><strong>Direction Toggle</strong> — Switch between left-to-right (LR) and top-to-bottom (TB) layouts.</li>
        </ul>
        <h4>Node Interactions</h4>
        <ul>
          <li><strong>Click</strong> a node to open the <strong>Detail Panel</strong> showing schema, description, upstream/downstream dependencies.</li>
          <li><strong>Highlight Lineage</strong> — Recursively highlights all ancestors and descendants, dimming everything else.</li>
          <li><Eye size={14} style={{verticalAlign:'middle'}} /> <strong>View Code</strong> — Opens a modal with the model's raw dbt code and compiled SQL side by side.</li>
          <li><strong>Drag</strong> nodes to rearrange the layout manually.</li>
        </ul>
        <h4>Saved Views</h4>
        <p>
          After filtering and arranging nodes to your liking, save the entire state as a <strong>Named View</strong> 
          (e.g. "Finance Core", "Marketing Pipeline"). Views are persisted to the database and accessible from any device.
        </p>
        <h4>Export</h4>
        <ul>
          <li><Download size={14} style={{verticalAlign:'middle'}} /> <strong>Viewport Image</strong> — Captures exactly what you see on screen as a transparent PNG, perfect for presentations and documentation.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'docs',
    title: 'dbt Docs',
    icon: <BookOpen size={20} />,
    content: (
      <>
        <p>
          The <strong>dbt Docs</strong> page lets you generate and browse your project's auto-documentation directly inside AMS.
        </p>
        <h4>How It Works</h4>
        <ol>
          <li>Click <strong>"Generate Docs"</strong> to run <code>dbt docs generate</code> on the server.</li>
          <li>Once generated, the documentation is served as static HTML that you can preview inline or open in a new tab.</li>
        </ol>
        <h4>Tips</h4>
        <ul>
          <li>Re-generate docs after significant model changes to keep the catalog current.</li>
          <li>The inline preview works, but opening in a new tab provides the best browsing experience.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'settings',
    title: 'Settings',
    icon: <Settings size={20} />,
    content: (
      <>
        <p>
          The <strong>Settings</strong> page provides visibility into your Git repository state and dbt profile configuration.
        </p>
        <h4>Git Repository</h4>
        <ul>
          <li>View the current branch, remote URL, ahead/behind status, and latest commit details.</li>
          <li><strong>Pull</strong> — Manually trigger a <code>git pull</code> to synchronize the server's code with the remote repository.</li>
          <li><strong>Recent Commits</strong> — Browse the latest 10 commits with SHA, author, and message.</li>
        </ul>
        <h4>profiles.yml</h4>
        <p>
          Displays the detected dbt profile: profile name, default target, adapter type, and available targets. 
          This is read-only in the current version — edit the file directly on the server.
        </p>
      </>
    ),
  },
  {
    id: 'system',
    title: 'System Info',
    icon: <Monitor size={20} />,
    content: (
      <>
        <p>
          The <strong>System Info</strong> page is your diagnostic panel. It shows everything AMS detected about your environment.
        </p>
        <h4>Environment</h4>
        <ul>
          <li>Operating system, Python version and path, dbt version and path, Git version.</li>
          <li>AMS version and data directory location.</li>
          <li>Installed dbt adapters (postgres, bigquery, snowflake, etc.).</li>
        </ul>
        <h4>dbt Project</h4>
        <ul>
          <li>Project name, version, profile, model/test/seed/snapshot counts.</li>
          <li>Configured paths for models, tests, seeds, and target output.</li>
        </ul>
        <h4>Tips</h4>
        <ul>
          <li>If dbt or Git show as "Not found", verify your PATH or configure the explicit executable path in <code>ams.config.yaml</code>.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'shortcuts',
    title: 'Keyboard Shortcuts',
    icon: <Command size={20} />,
    content: (
      <>
        <p>
          AMS supports keyboard shortcuts for power users.
        </p>
        <table style={{ width: '100%', fontSize: '13px' }}>
          <thead><tr><th style={{textAlign:'left'}}>Shortcut</th><th style={{textAlign:'left'}}>Action</th></tr></thead>
          <tbody>
            <tr><td><kbd>Ctrl</kbd> + <kbd>K</kbd></td><td>Open Command Palette</td></tr>
            <tr><td><kbd>Esc</kbd></td><td>Close modal / palette</td></tr>
            <tr><td><kbd>[</kbd></td><td>Toggle sidebar collapse</td></tr>
          </tbody>
        </table>
      </>
    ),
  },
];

export default function UserGuide() {
  return (
    <>
      <div className="page-header">
        <div>
          <h2>User Guide</h2>
          <p>Complete documentation for Analytics Models Studio</p>
        </div>
      </div>
      <div className="page-body">
        <div className="guide-layout">
          {/* TOC Sidebar */}
          <nav className="guide-toc">
            <div className="guide-toc-title">Contents</div>
            {sections.map(section => (
              <a
                key={section.id}
                href={`#guide-${section.id}`}
                className="guide-toc-link"
                onClick={e => {
                  e.preventDefault();
                  document.getElementById(`guide-${section.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                {section.title}
              </a>
            ))}
          </nav>

          {/* Main Content */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="card mb-md" style={{ padding: '24px', display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{
                width: 48, height: 48, borderRadius: 'var(--radius-md)',
                background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <Zap size={24} color="white" fill="white" />
              </div>
              <div>
                <div className="font-semibold">Analytics Models Studio v0.1.0</div>
                <div className="text-xs text-muted" style={{ marginTop: '2px' }}>
                  Your self-hosted dbt pipeline orchestrator. This guide covers every section of the application.
                </div>
              </div>
            </div>

            {sections.map(section => (
              <div key={section.id} className="card mb-md" id={`guide-${section.id}`}>
                <div className="card-header" style={{ gap: '10px', marginBottom: '12px' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--accent-primary)' }}>
                    {section.icon}
                    <span className="card-title" style={{ fontSize: '16px', color: 'var(--text-primary)' }}>{section.title}</span>
                  </span>
                </div>
                <div className="guide-content">
                  {section.content}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
