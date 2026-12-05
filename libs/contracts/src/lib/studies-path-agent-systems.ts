import type { LearningPath, PathResource } from './studies-paths.js';

/*
 * Agent systems: the deep path on how agents are put together and made to
 * work as a team (the agent loop, context, skills, hooks, subagents,
 * scheduling, MCP, evals), climbing from Foundations to Expert. Agentic
 * engineering (ai-coding) is the broad tour; this one goes deep, and every
 * stage has a hands-on exercise in the Life Island repository, so what you
 * learn turns into work you can show.
 *
 * Resources link to official docs, specifications and the builders' own
 * engineering writing, checked in December 2026. The resource scout keeps
 * them current from the sources below.
 */

const r = (label: string, url: string | null, free = true): PathResource => ({
  label,
  url,
  free,
});

export const AGENT_SYSTEMS_PATH: LearningPath = {
  id: 'agent-systems',
  topic: 'ai',
  emblem: '🤖',
  name: 'Agent systems: skills, hooks and orchestration',
  summary:
    'Go deep on how agents work and work together: the agent loop, context engineering, skills, hooks and permissions, subagents and orchestration, scheduled agents, MCP, and evals, each with an exercise in Life Island.',
  why: 'Agents, skills, hooks, schedules and multi-agent orchestration are how software gets built now, and being fluent in them is part of your job. This path takes you from knowing the words to designing agent systems others rely on, one working piece of Life Island at a time. The broad tour lives in Agentic engineering; this is the deep dive.',
  level: 'beginner',
  capstone:
    'A multi-agent feature shipped in Life Island from start to finish: an orchestrator with specialised subagents, a skill that encodes the house rules, hooks as guardrails, an MCP server over the areas, a weekly schedule within a budget, registered as an AI tool, and an eval suite that runs in CI.',
  certifications: [
    'Anthropic Academy course certificates: Claude Code in Action, Introduction to agent skills, Introduction to subagents, Introduction to Model Context Protocol, Model Context Protocol: Advanced Topics',
  ],
  sources: [
    'code.claude.com',
    'platform.claude.com',
    'docs.claude.com',
    'anthropic.com/research',
    'anthropic.com/engineering',
    'anthropic.com/news',
    'claude.com/blog',
    'modelcontextprotocol.io',
    'blog.modelcontextprotocol.io',
    'agentskills.io',
    'github.com/anthropics',
    'github.com/modelcontextprotocol',
    'a2a-protocol.org',
    'openai.github.io/openai-agents-js',
    'docs.langchain.com',
    'opentelemetry.io',
    'genai.owasp.org',
    'simonwillison.net',
  ],
  stages: [
    // ------------------------------------------------------- 1. the loop
    {
      id: 'loop',
      title: 'The agent loop',
      goal: 'Know what an agent is: a model calling tools in a loop until the task is done.',
      level: 'foundations',
      checkpoint:
        'Your own hand-written agent answers three questions about the Life Island repository correctly, and you can explain every turn of its transcript: why it called each tool, what it cost and why it stopped.',
      steps: [
        {
          id: 'agent-systems.loop.how-agents-work',
          title: 'How an agent works',
          kind: 'learn',
          hours: 3,
          detail:
            'Read how Claude Code gathers context, acts and checks its work, then how tool use works at the API level: the model asks for a tool, your code runs it, the result goes back, until stop_reason is end_turn. Finish with the difference between a workflow (you write the steps) and an agent (the model picks them).',
          outcome:
            'You can draw the agent loop and say when a fixed workflow beats an agent.',
          resources: [
            r(
              'Claude Code docs, How Claude Code works',
              'https://code.claude.com/docs/en/how-claude-code-works',
            ),
            r(
              'Claude docs, How tool use works',
              'https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works',
            ),
            r(
              'Anthropic, Building effective agents',
              'https://www.anthropic.com/research/building-effective-agents',
            ),
          ],
        },
        {
          id: 'agent-systems.loop.build-a-loop',
          title: 'Write an agent loop by hand',
          kind: 'build',
          hours: 5,
          detail:
            'Exercise in Life Island: in a scratch script on a branch, with the @anthropic-ai/sdk the repo already uses, give Claude two read-only tools: list_projects (runs `npx nx show projects`) and read_doc (reads a file under docs/ only). Ask it "Which services publish GET /attention, and what does docs/guides/code-sharing.md say about it?". Log every turn: the tool calls, input and output tokens, and stop_reason.',
          outcome:
            'A 100-line agent you understand line by line, and a transcript you can read.',
          resources: [
            r(
              'Claude docs, Build a tool-using agent',
              'https://platform.claude.com/docs/en/agents-and-tools/tool-use/build-a-tool-using-agent',
            ),
            r(
              'Claude Agent SDK, The agent loop',
              'https://code.claude.com/docs/en/agent-sdk/agent-loop',
            ),
          ],
        },
        {
          id: 'agent-systems.loop.read-transcripts',
          title: 'Read transcripts like a debugger',
          kind: 'practice',
          hours: 2,
          detail:
            'Run the same question in Claude Code and in your loop. Use /context and the transcript to see what each one loaded, which turns were wasted, and where a better tool description or a tighter tool result would have saved a call. Change one thing and run it again.',
          outcome:
            'You find why an agent went wrong from its transcript, not by guessing.',
          resources: [
            r(
              'Claude Code docs, Explore the context window',
              'https://code.claude.com/docs/en/context-window',
            ),
          ],
        },
      ],
    },
    // ------------------------------------------------------- 2. context
    {
      id: 'context',
      title: 'Context engineering',
      goal: 'Give an agent exactly what it needs, and nothing more, at every turn.',
      level: 'foundations',
      checkpoint:
        'The Life Island CLAUDE.md is leaner, the same three tasks still succeed with fewer tokens at startup (before and after numbers from /context), and you can say what belongs in CLAUDE.md, a skill, a doc or memory.',
      steps: [
        {
          id: 'agent-systems.context.principles',
          title: 'Context is a budget',
          kind: 'learn',
          hours: 3,
          detail:
            'Why more context makes agents worse past a point, and the tools against it: a short system prompt, just-in-time retrieval instead of loading everything, compaction and context editing for long runs, and notes the agent writes for itself.',
          outcome:
            'You treat every token in the context as a cost and can name what to cut.',
          resources: [
            r(
              'Anthropic, Effective context engineering for AI agents',
              'https://www.anthropic.com/research/effective-context-engineering-for-ai-agents',
            ),
            r(
              'Claude docs, Compaction',
              'https://platform.claude.com/docs/en/build-with-claude/compaction',
            ),
            r(
              'Claude docs, Context editing',
              'https://platform.claude.com/docs/en/build-with-claude/context-editing',
            ),
          ],
        },
        {
          id: 'agent-systems.context.claude-md',
          title: 'Tune the Life Island CLAUDE.md',
          kind: 'build',
          hours: 4,
          detail:
            'Exercise in Life Island: measure what the root CLAUDE.md and AGENTS.md load with /context. Keep the root to the rules every session needs (architecture principles, Nx tags, the AI tools rule), move what only one area needs into a nested CLAUDE.md (for example apps/svc-studies/) or a path-scoped rule, and point to docs/guides instead of copying them. Re-run three real tasks to check nothing got worse.',
          outcome:
            'A project memory that is short, layered and measured, not a dump of everything.',
          resources: [
            r(
              'Claude Code docs, How Claude remembers your project',
              'https://code.claude.com/docs/en/memory',
            ),
            r(
              'Claude Code docs, Best practices',
              'https://code.claude.com/docs/en/best-practices',
            ),
          ],
        },
        {
          id: 'agent-systems.context.memory',
          title: 'Memory across sessions',
          kind: 'practice',
          hours: 3,
          detail:
            'Learn the kinds of agent memory (working, episodic, semantic, procedural) and when each pays off. Then give the agent loop from stage 1 the memory tool, backed by a folder, so a second run reuses what the first learned about the repository instead of exploring again.',
          outcome:
            'You can add memory to an agent and show the tokens it saves on a second run.',
          resources: [
            r(
              'Anthropic, The components of agent memory',
              'https://www.anthropic.com/research/components-of-agent-memory',
            ),
            r(
              'Claude docs, Memory tool',
              'https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool',
            ),
          ],
        },
      ],
    },
    // ------------------------------------------------------- 3. skills
    {
      id: 'skills',
      title: 'Skills',
      goal: 'Package a repeatable procedure so any agent can load it only when it is needed.',
      level: 'working',
      checkpoint:
        'A Life Island skill is in the repository, triggers on the requests it should and not on the others (your 15-prompt check), and a fresh session uses it to do the job right the first time.',
      steps: [
        {
          id: 'agent-systems.skills.what',
          title: 'Agent Skills and progressive disclosure',
          kind: 'learn',
          hours: 3,
          detail:
            'A skill is a folder with a SKILL.md: a name and description the agent always sees, instructions it reads only when the task matches, and scripts or references it opens only when needed. Learn the open format, and when to reach for a skill instead of CLAUDE.md, a subagent, a hook or an MCP server.',
          outcome:
            'You pick the right container for a piece of know-how and can explain why.',
          resources: [
            r(
              'Anthropic, Equipping agents for the real world with Agent Skills',
              'https://www.anthropic.com/research/equipping-agents-for-the-real-world-with-agent-skills',
            ),
            r(
              'Claude Code docs, Skills',
              'https://code.claude.com/docs/en/skills',
            ),
            r(
              'Agent Skills, the open specification',
              'https://agentskills.io/',
            ),
            r(
              'Anthropic Academy, Introduction to agent skills',
              'https://anthropic.skilljar.com/',
            ),
          ],
        },
        {
          id: 'agent-systems.skills.build',
          title: 'Write the "add an AI tool" skill',
          kind: 'build',
          hours: 5,
          detail:
            'Exercise in Life Island: every AI feature follows docs/guides/ai-tools.md (register in AI_TOOLS, gate it by its Settings switch, call the model through AiAssistant, show it with <ui-ai-panel> and <li-ai-tool>). Turn that checklist into a skill under .claude/skills/, with a script that checks a new tool is registered and gated, and a reference to the guide instead of a copy of it. Look at the Nx skills already in .agents/skills for the shape.',
          outcome:
            'A skill that makes any session follow the house rules for AI features.',
          resources: [
            r(
              'Claude docs, Skill authoring best practices',
              'https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices',
            ),
            r(
              "Anthropic's example skills, with skill-creator",
              'https://github.com/anthropics/skills',
            ),
          ],
        },
        {
          id: 'agent-systems.skills.test',
          title: 'Test when a skill triggers',
          kind: 'practice',
          hours: 3,
          detail:
            'A skill is only as good as its description. Write ten requests that should load your skill and five that should not, run each in a fresh session, and rewrite the description until it scores at least 14 of 15. Then package it as a plugin so another repository can install it.',
          outcome:
            'You measure a skill instead of hoping it gets used, and can share it as a plugin.',
          resources: [
            r(
              'Claude Code docs, Evaluate plugins and skills',
              'https://code.claude.com/docs/en/plugin-evals',
            ),
            r(
              'Claude Code docs, Plugins',
              'https://code.claude.com/docs/en/plugins/overview',
            ),
          ],
        },
      ],
    },
    // ------------------------------------------------------- 4. guardrails
    {
      id: 'guardrails',
      title: 'Hooks and permissions',
      goal: 'Let agents work on their own safely: checks that always run, actions that never happen.',
      level: 'working',
      checkpoint:
        'A Claude Code session that edits a Life Island service gets formatted, linted and tested without being asked, cannot touch .env or force-push, and you can show the log of one action a hook blocked.',
      steps: [
        {
          id: 'agent-systems.guardrails.hooks',
          title: 'Hooks: deterministic control',
          kind: 'learn',
          hours: 3,
          detail:
            'A prompt asks; a hook enforces. Learn the hook events (PreToolUse, PostToolUse, Stop, SessionStart, the subagent and task events), how a hook blocks or adds feedback with its exit code or JSON output, and the same hooks in the Agent SDK.',
          outcome:
            'You know which rule to write as a hook and which to leave in the prompt.',
          resources: [
            r(
              'Claude Code docs, Hooks guide',
              'https://code.claude.com/docs/en/hooks-guide',
            ),
            r(
              'Claude Code docs, Hooks reference',
              'https://code.claude.com/docs/en/hooks',
            ),
            r(
              'Claude Agent SDK, Hooks',
              'https://code.claude.com/docs/en/agent-sdk/hooks',
            ),
          ],
        },
        {
          id: 'agent-systems.guardrails.build',
          title: 'Guardrail hooks for Life Island',
          kind: 'build',
          hours: 5,
          detail:
            'Exercise in Life Island, in .claude/settings.json: a PostToolUse hook that runs prettier and `npx nx affected -t lint` on what was edited; a PreToolUse hook that blocks writes to .env files and any import from one app into another (the Nx rule in CLAUDE.md); and a Stop hook that sends the agent back to work while `npx nx affected -t test` fails.',
          outcome:
            'Quality checks that run on every agent edit, whoever wrote the prompt.',
          resources: [
            r(
              'Claude Code docs, Hooks guide',
              'https://code.claude.com/docs/en/hooks-guide',
            ),
          ],
        },
        {
          id: 'agent-systems.guardrails.permissions',
          title: 'Permissions, sandboxing and auto mode',
          kind: 'practice',
          hours: 4,
          detail:
            'Write allow and deny rules so routine nx and npm commands run without prompts while destructive ones (force-push, rm -rf, dropping a database) never run. Turn on the sandbox and see what it stops. Then try to break your setup: put a prompt injection in a fake doc and ask the agent to summarise it.',
          outcome:
            'An agent setup with fewer prompts and a smaller blast radius, tested against an attack.',
          resources: [
            r(
              'Claude Code docs, Permissions',
              'https://code.claude.com/docs/en/permissions',
            ),
            r(
              'Claude Code docs, Sandboxing',
              'https://code.claude.com/docs/en/sandboxing',
            ),
            r(
              'Anthropic, How we built Claude Code auto mode',
              'https://www.anthropic.com/research/claude-code-auto-mode',
            ),
          ],
        },
      ],
    },
    // ------------------------------------------------------- 5. orchestration
    {
      id: 'orchestration',
      title: 'Subagents and orchestration',
      goal: 'Split work across agents that each keep a clean context, and bring it back together.',
      level: 'professional',
      checkpoint:
        'One real Life Island change shipped by an orchestrator and your subagents, with a short note comparing tokens, time and quality against doing it in one session.',
      steps: [
        {
          id: 'agent-systems.orchestration.patterns',
          title: 'Orchestrator and workers',
          kind: 'learn',
          hours: 4,
          detail:
            'The patterns that work: an orchestrator that plans and delegates, workers with their own context and tools that report back a summary, fan-out for independent work, and handoffs. Learn the difference between subagents (report to the caller) and agent teams (share a task list and message each other), and when many agents cost more than they give.',
          outcome:
            'You can sketch a multi-agent design and defend why it needs more than one agent.',
          resources: [
            r(
              'Claude Code docs, Subagents',
              'https://code.claude.com/docs/en/sub-agents',
            ),
            r(
              'Claude Code docs, Agent teams',
              'https://code.claude.com/docs/en/agent-teams',
            ),
            r(
              'Anthropic, How we built our multi-agent research system',
              'https://www.anthropic.com/research/multi-agent-research-system',
            ),
            r(
              'Anthropic Academy, Introduction to subagents',
              'https://anthropic.skilljar.com/',
            ),
          ],
        },
        {
          id: 'agent-systems.orchestration.subagents',
          title: 'Three subagents for Life Island',
          kind: 'build',
          hours: 5,
          detail:
            'Exercise in Life Island, in .claude/agents/: an explorer (read-only tools, a small fast model) that finds where something lives across the Nx projects; a reviewer that checks a diff against docs/guides/design-guidelines.md and docs/guides/code-sharing.md; and a test-runner that runs `npx nx affected -t test` and reports only the failures. Give each the fewest tools it needs.',
          outcome:
            'Reusable specialists that keep the main session focused and cheap.',
          resources: [
            r(
              'Claude Code docs, Subagents',
              'https://code.claude.com/docs/en/sub-agents',
            ),
            r(
              'Claude Agent SDK, Subagents',
              'https://code.claude.com/docs/en/agent-sdk/subagents',
            ),
          ],
        },
        {
          id: 'agent-systems.orchestration.ship',
          title: 'Orchestrate a cross-layer change',
          kind: 'practice',
          hours: 6,
          detail:
            'Pick a change that touches libs/contracts, a svc-* service and its mfe-* page. Have the main session plan it and hand each layer to a worker in its own git worktree, with your reviewer and test-runner at the end. Track tokens and time, then do a similar change in one session and compare.',
          outcome:
            'Numbers, not opinions, on when orchestration pays off for your work.',
          resources: [
            r(
              'Claude Code docs, Worktrees',
              'https://code.claude.com/docs/en/worktrees',
            ),
            r(
              'Anthropic, Building a C compiler with a team of parallel Claudes',
              'https://www.anthropic.com/research/building-c-compiler',
            ),
          ],
        },
        {
          id: 'agent-systems.orchestration.ecosystem',
          title: 'Beyond one vendor: A2A and other SDKs',
          kind: 'learn',
          hours: 3,
          detail:
            'Your job will not use only one stack. See how the same ideas look elsewhere: handoffs in the OpenAI Agents SDK, graphs of state in LangGraph, and the A2A protocol for agents of different vendors talking to each other. Map each to what you built with Claude.',
          outcome:
            'You can read any agent framework and translate it to the patterns you know.',
          resources: [
            r('A2A Protocol', 'https://a2a-protocol.org/latest/'),
            r(
              'OpenAI Agents SDK (TypeScript)',
              'https://openai.github.io/openai-agents-js/',
            ),
            r(
              'LangGraph overview',
              'https://docs.langchain.com/oss/javascript/langgraph/overview',
            ),
          ],
        },
      ],
    },
    // ------------------------------------------------------- 6. background
    {
      id: 'background',
      title: 'Scheduled and background agents',
      goal: 'Run agents without you there: on a schedule, on an event, for hours, within a budget.',
      level: 'professional',
      checkpoint:
        'An agent runs on a schedule without you, stays within a budget, and its last three runs each left something useful you can show (an issue, a pull request or a report).',
      steps: [
        {
          id: 'agent-systems.background.headless',
          title: 'Headless, scheduled and event-driven',
          kind: 'learn',
          hours: 3,
          detail:
            'The ways an agent runs without a person at the keyboard: headless mode and the Agent SDK in a script, scheduled tasks in the cloud, and GitHub Actions on a pull request or a push. Learn what changes when nobody can answer a permission prompt.',
          outcome:
            'You pick the right trigger and runtime for an unattended agent.',
          resources: [
            r(
              'Claude Code docs, Run Claude Code programmatically',
              'https://code.claude.com/docs/en/headless',
            ),
            r(
              'Claude Code docs, Cloud scheduled tasks',
              'https://code.claude.com/docs/en/routines',
            ),
            r(
              'Claude Code docs, GitHub Actions',
              'https://code.claude.com/docs/en/github-actions',
            ),
          ],
        },
        {
          id: 'agent-systems.background.weekly-review',
          title: 'A weekly review agent for Life Island',
          kind: 'build',
          hours: 5,
          detail:
            "Exercise in Life Island: a scheduled task that, every Monday, reads the past week's merged pull requests, checks them against the review checklist in docs/guides/design-guidelines.md and the rules in docs/guides/code-sharing.md, and opens one issue with what slipped through. Read-only tools, a token budget, and a run log.",
          outcome:
            'An agent that works for you every week and costs a known amount.',
          resources: [
            r(
              'Claude Code docs, Cloud scheduled tasks',
              'https://code.claude.com/docs/en/routines',
            ),
            r(
              'Claude Code docs, Manage costs',
              'https://code.claude.com/docs/en/costs',
            ),
          ],
        },
        {
          id: 'agent-systems.background.long-running',
          title: 'Harnesses for long-running work',
          kind: 'practice',
          hours: 4,
          detail:
            "Read how long-running agents keep going across context windows: a progress file, small verified increments, a fresh session that picks up from notes. Then study Life Island's own scheduled agent, the resource scout (apps/svc-studies/src/app/studies/resource-scout.ts): its monthly budget, stale-run detection, retry delay and the spending guard that fails closed. Write down which pattern each line implements and add a test for one.",
          outcome:
            'You can make an unattended agent survive restarts, failures and its own long runs.',
          resources: [
            r(
              'Anthropic, Effective harnesses for long-running agents',
              'https://www.anthropic.com/research/effective-harnesses-for-long-running-agents',
            ),
            r(
              'Anthropic, Harness design for long-running application development',
              'https://www.anthropic.com/research/harness-design-long-running-apps',
            ),
          ],
        },
      ],
    },
    // ------------------------------------------------------- 7. MCP
    {
      id: 'mcp',
      title: 'MCP: agents meet real tools and data',
      goal: 'Connect agents to systems through a standard protocol, and write a server yourself.',
      level: 'professional',
      checkpoint:
        'Claude Code answers "What needs me this week across Life Island?" through your MCP server alone, and the server passes the MCP Inspector and your ten-task tool eval.',
      steps: [
        {
          id: 'agent-systems.mcp.protocol',
          title: 'The Model Context Protocol',
          kind: 'learn',
          hours: 4,
          detail:
            'Hosts, clients and servers; tools, resources and prompts; elicitation; transports and authorization. Read the current specification and what changed in it (stateless requests, and extensions such as Tasks for long-running work and Skills over MCP), then connect a few servers to Claude Code.',
          outcome:
            'You can explain MCP and choose between a tool, a resource and a prompt.',
          resources: [
            r(
              'MCP specification, 2026-07-28',
              'https://modelcontextprotocol.io/specification/2026-07-28',
            ),
            r(
              'Claude Code docs, Connect tools with MCP',
              'https://code.claude.com/docs/en/mcp',
            ),
            r(
              'Anthropic Academy, Introduction to MCP and MCP: Advanced Topics',
              'https://anthropic.skilljar.com/',
            ),
          ],
        },
        {
          id: 'agent-systems.mcp.server',
          title: 'A Life Island MCP server',
          kind: 'build',
          hours: 8,
          detail:
            "Exercise in Life Island: with the official TypeScript SDK, write a read-only server that exposes every area's GET /attention and GET /deadlines (the endpoints docs/guides/code-sharing.md makes every area publish) as tools, through the gateway with your own session. Test it in the MCP Inspector, then connect it to Claude Code.",
          outcome:
            'A working MCP server over your own app that any MCP client can use.',
          resources: [
            r(
              'MCP docs, Build an MCP server',
              'https://modelcontextprotocol.io/docs/develop/build-server',
            ),
            r(
              'MCP TypeScript SDK',
              'https://github.com/modelcontextprotocol/typescript-sdk',
            ),
            r(
              'MCP Inspector',
              'https://modelcontextprotocol.io/docs/tools/inspector',
            ),
          ],
        },
        {
          id: 'agent-systems.mcp.tool-design',
          title: 'Tools an agent uses well',
          kind: 'practice',
          hours: 4,
          detail:
            'Write ten real questions for your server and run them. Then improve it the way Anthropic does: clearer names and descriptions, fewer and higher-level tools, smaller responses, helpful errors. Learn when tool search or code execution beats loading every tool. Re-run the ten questions and compare.',
          outcome:
            'Tool design you can measure, with the eval to prove it improved.',
          resources: [
            r(
              'Anthropic, Writing effective tools for agents',
              'https://www.anthropic.com/research/writing-tools-for-agents',
            ),
            r(
              'Anthropic, Code execution with MCP',
              'https://www.anthropic.com/research/code-execution-with-mcp',
            ),
            r(
              'Anthropic, Advanced tool use',
              'https://www.anthropic.com/research/advanced-tool-use',
            ),
          ],
        },
      ],
    },
    // ------------------------------------------------------- 8. evals
    {
      id: 'evals',
      title: 'Evals, reliability and cost',
      goal: 'Know with numbers whether your agents work, what they cost and when they are unsafe.',
      level: 'expert',
      checkpoint:
        'Every agent you built has an eval with a pass rate, a cost per run and a latency you track, and at least one change was kept or reverted because of those numbers.',
      steps: [
        {
          id: 'agent-systems.evals.agent-evals',
          title: 'Evals for agents',
          kind: 'learn',
          hours: 4,
          detail:
            'Agents are graded on outcomes and on the path: did the task get done, with how many turns and tools. Learn tasks, trials and graders (code, model and human), pass@k, and why infrastructure noise can move a score more than your change did.',
          outcome:
            'You can design an eval that tells a real improvement from noise.',
          resources: [
            r(
              'Anthropic, Demystifying evals for AI agents',
              'https://www.anthropic.com/research/demystifying-evals-for-ai-agents',
            ),
            r(
              'Claude docs, Create strong empirical evaluations',
              'https://platform.claude.com/docs/en/test-and-evaluate/develop-tests',
            ),
            r(
              'Anthropic, Quantifying infrastructure noise in agentic coding evals',
              'https://www.anthropic.com/research/infrastructure-noise',
            ),
          ],
        },
        {
          id: 'agent-systems.evals.suite',
          title: 'An eval suite in CI',
          kind: 'build',
          hours: 8,
          detail:
            'Exercise in Life Island: twenty tasks with expected outcomes for your MCP server and subagents (and one for the resource scout: does it return only current, primary sources?). Grade with code where you can and with a model where you must, trace runs with OpenTelemetry, and run the suite in .github/workflows on a schedule, tracking pass rate, tokens and latency.',
          outcome:
            'A regression net for agents, so a prompt or model change cannot silently break them.',
          resources: [
            r(
              'Claude Agent SDK, Observability',
              'https://code.claude.com/docs/en/agent-sdk/observability',
            ),
            r(
              'OpenTelemetry, semantic conventions for generative AI',
              'https://opentelemetry.io/docs/specs/semconv/gen-ai/',
            ),
          ],
        },
        {
          id: 'agent-systems.evals.cost',
          title: 'Cost and latency trade-offs',
          kind: 'practice',
          hours: 4,
          detail:
            "Measure what a feature costs through your orchestrator. Route the explorer to a small model, cache the stable prefix, cut tool output, cap the turns, and keep a budget like Life Island's spending guard (docs/guides/ai-tools.md). Keep each change only if the eval score holds.",
          outcome:
            'You halve an agent’s cost or time without losing quality, and can show it.',
          resources: [
            r(
              'Claude Code docs, Manage costs',
              'https://code.claude.com/docs/en/costs',
            ),
            r(
              'Claude Code docs, Monitoring usage',
              'https://code.claude.com/docs/en/monitoring-usage',
            ),
          ],
        },
        {
          id: 'agent-systems.evals.security',
          title: 'Agent security review',
          kind: 'practice',
          hours: 4,
          detail:
            'Review your agents against the agentic threats: prompt injection through tool results, excessive permissions, data leaving through tools, a compromised MCP server. Apply containment in layers, as Anthropic does, and write the threat model into the pull request of your capstone.',
          outcome:
            'Agents with a written threat model and the controls that answer it.',
          resources: [
            r(
              'Anthropic, How we contain Claude across products',
              'https://www.anthropic.com/research/how-we-contain-claude',
            ),
            r(
              'OWASP Top 10 for agentic applications (2026)',
              'https://genai.owasp.org/top-10-for-agentic-applications-2026/',
            ),
          ],
        },
      ],
    },
    // ------------------------------------------------------- 9. capstone
    {
      id: 'capstone',
      title: 'Capstone: a multi-agent feature',
      goal: 'Ship a multi-agent feature in Life Island from start to finish, and teach it.',
      level: 'expert',
      checkpoint:
        'The feature is merged, runs every week within its budget, has its evals in CI, and you explained its architecture to others in a talk or a write-up.',
      steps: [
        {
          id: 'agent-systems.capstone.design',
          title: 'Design the system',
          kind: 'build',
          hours: 4,
          detail:
            "Pick a feature, for example a weekly life review that reads every area through your MCP server, has one subagent per area find what needs you, and has an orchestrator write one prioritised list. Write the design: agents and their tools, the skill with the house rules, hooks, schedule, budget, evals and threat model. Follow docs/architecture.md's new feature checklist and register it in AI_TOOLS.",
          outcome: 'A design another engineer could review and build from.',
          resources: [
            r(
              'Life Island, docs/guides/ai-tools.md',
              'https://github.com/albertoscandolara/life-island/blob/main/docs/guides/ai-tools.md',
            ),
            r(
              'Claude docs, Managed Agents: multi-agent orchestration',
              'https://platform.claude.com/docs/en/managed-agents/multiagent-orchestration',
            ),
          ],
        },
        {
          id: 'agent-systems.capstone.ship',
          title: 'Build and ship it',
          kind: 'build',
          hours: 16,
          detail:
            'Build it with the agents you set up along the path, behind its Settings switch, shown with <ui-ai-panel> and <li-ai-tool>. Merge it only when the eval suite passes, the hooks are green and the cost per run is inside the budget.',
          outcome:
            'A multi-agent feature in production in your own app, with the numbers to back it.',
          resources: [
            r(
              'Claude Agent SDK, Overview',
              'https://code.claude.com/docs/en/agent-sdk/overview',
            ),
          ],
        },
        {
          id: 'agent-systems.capstone.teach',
          title: 'Teach it and keep current',
          kind: 'practice',
          hours: 4,
          detail:
            "Give a 15-minute talk or write a post on what you built: the architecture, what failed and what the evals showed. Then keep up: once a month, read the Claude Code changelog, Anthropic's engineering posts and the MCP blog, and pin what changes your practice (the resource scout brings you the best of it).",
          outcome:
            'You are the person your team asks about agents, and you stay current.',
          resources: [
            r(
              'Claude Code changelog',
              'https://code.claude.com/docs/en/changelog',
            ),
            r(
              'Anthropic, Engineering',
              'https://www.anthropic.com/engineering',
            ),
            r('MCP blog', 'https://blog.modelcontextprotocol.io/'),
          ],
        },
      ],
    },
  ],
};
