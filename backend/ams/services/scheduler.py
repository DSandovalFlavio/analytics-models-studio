"""Scheduler service — manages cron-based job scheduling with APScheduler."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Callable, Optional

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from croniter import croniter

logger = logging.getLogger(__name__)


class SchedulerService:
    """Wraps APScheduler to manage dbt job scheduling."""

    def __init__(self):
        self._scheduler = BackgroundScheduler(
            timezone="UTC",
            job_defaults={
                "coalesce": True,  # If multiple runs were missed, run only once
                "max_instances": 1,
                "misfire_grace_time": 300,  # 5 minutes grace time
            },
        )
        self._trigger_callback: Optional[Callable] = None

    def start(self) -> None:
        """Start the scheduler."""
        if not self._scheduler.running:
            self._scheduler.start()
            logger.info("Scheduler started")

    def stop(self) -> None:
        """Stop the scheduler."""
        if self._scheduler.running:
            self._scheduler.shutdown(wait=False)
            logger.info("Scheduler stopped")

    def set_trigger_callback(self, callback: Callable) -> None:
        """Set the callback that fires when a job should be triggered.

        The callback receives (job_id: str) as argument.
        """
        self._trigger_callback = callback

    def add_job(self, job_id: str, cron_expression: str) -> bool:
        """Add or update a scheduled job.

        Args:
            job_id: Unique job identifier
            cron_expression: Standard 5-field cron expression (e.g., "0 2 * * *")

        Returns:
            True if successful, False if the cron expression is invalid
        """
        if not self.validate_cron(cron_expression):
            return False

        # Parse cron expression into APScheduler trigger
        parts = cron_expression.split()
        if len(parts) != 5:
            return False

        trigger = CronTrigger(
            minute=parts[0],
            hour=parts[1],
            day=parts[2],
            month=parts[3],
            day_of_week=parts[4],
        )

        # Remove existing job if it exists
        self.remove_job(job_id)

        # Add the job
        self._scheduler.add_job(
            func=self._on_trigger,
            trigger=trigger,
            args=[job_id],
            id=f"ams_job_{job_id}",
            name=f"AMS Job {job_id}",
            replace_existing=True,
        )

        logger.info(f"Scheduled job {job_id} with cron '{cron_expression}'")
        return True

    def remove_job(self, job_id: str) -> None:
        """Remove a scheduled job."""
        try:
            self._scheduler.remove_job(f"ams_job_{job_id}")
            logger.info(f"Removed scheduled job {job_id}")
        except Exception:
            pass

    def pause_job(self, job_id: str) -> None:
        """Pause a scheduled job."""
        try:
            self._scheduler.pause_job(f"ams_job_{job_id}")
        except Exception:
            pass

    def resume_job(self, job_id: str) -> None:
        """Resume a paused job."""
        try:
            self._scheduler.resume_job(f"ams_job_{job_id}")
        except Exception:
            pass

    def get_next_run(self, job_id: str) -> Optional[datetime]:
        """Get the next scheduled run time for a job."""
        try:
            job = self._scheduler.get_job(f"ams_job_{job_id}")
            if job and job.next_run_time:
                return job.next_run_time
        except Exception:
            pass
        return None

    def _on_trigger(self, job_id: str) -> None:
        """Called by APScheduler when a job should run."""
        logger.info(f"Scheduler triggered job {job_id}")
        if self._trigger_callback:
            self._trigger_callback(job_id)

    @staticmethod
    def validate_cron(expression: str) -> bool:
        """Validate a cron expression."""
        try:
            croniter(expression)
            return True
        except (ValueError, KeyError):
            return False

    @staticmethod
    def get_next_runs(expression: str, count: int = 5) -> list[datetime]:
        """Get the next N run times for a cron expression."""
        try:
            cron = croniter(expression, datetime.now(timezone.utc))
            return [cron.get_next(datetime) for _ in range(count)]
        except (ValueError, KeyError):
            return []

    @staticmethod
    def cron_to_readable(expression: str) -> str:
        """Convert a cron expression to a human-readable string."""
        parts = expression.split()
        if len(parts) != 5:
            return expression

        minute, hour, day, month, dow = parts

        # Simple patterns
        if expression == "* * * * *":
            return "Every minute"
        if minute != "*" and hour != "*" and day == "*" and month == "*" and dow == "*":
            return f"Every day at {hour.zfill(2)}:{minute.zfill(2)}"
        if minute != "*" and hour != "*" and day == "*" and month == "*" and dow != "*":
            dow_names = {
                "0": "Sunday", "1": "Monday", "2": "Tuesday",
                "3": "Wednesday", "4": "Thursday", "5": "Friday", "6": "Saturday",
                "7": "Sunday",
            }
            dow_name = dow_names.get(dow, dow)
            return f"Every {dow_name} at {hour.zfill(2)}:{minute.zfill(2)}"
        if minute != "*" and hour != "*" and day != "*" and month == "*" and dow == "*":
            return f"Monthly on day {day} at {hour.zfill(2)}:{minute.zfill(2)}"
        if minute == "0" and hour == "*" and day == "*" and month == "*" and dow == "*":
            return "Every hour"
        if minute.startswith("*/") and hour == "*" and day == "*":
            interval = minute[2:]
            return f"Every {interval} minutes"
        if minute == "0" and hour.startswith("*/") and day == "*":
            interval = hour[2:]
            return f"Every {interval} hours"

        return expression  # Return raw if no simple pattern matches


# Global instance
_scheduler: Optional[SchedulerService] = None


def get_scheduler() -> SchedulerService:
    global _scheduler
    if _scheduler is None:
        _scheduler = SchedulerService()
    return _scheduler
