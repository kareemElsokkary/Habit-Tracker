# Product Requirements Document (PRD)

## 1. Product overview

**Product name:** move  
**Product type:** Web application  
**Status:** MVP definition

move helps people build positive habits and reduce unwanted habits by making daily actions visible and encouraging reflection when a habit is missed.

The MVP focuses on habit management, daily tracking, failure reflection, recovery planning, and simple progress statistics. AI-powered recommendations are intentionally deferred until the core experience is validated.

## 2. Problem statement

People often set goals but struggle to maintain consistency. Many habit apps record whether an action was completed but do not help users understand why they missed it or decide how to recover.

move aims to connect tracking with reflection: users can see what happened, identify obstacles, and choose a manageable next step.

## 3. Target users

People who want to:
- Establish and maintain positive daily or recurring habits.
- Reduce or stop unwanted behaviors.
- Understand patterns behind missed habits.
- Monitor progress without being discouraged by occasional setbacks.

## 4. Product goals

1. Make it easy to create and manage habits.
2. Make daily progress quick to record.
3. Make calender that show the process of everyday
4. Categorize habits into four types: Daily Habits, New Habits to Try, Habits to Reduce, and Habits to Quit.
5. Help users reflect constructively when they miss a habit.
6. Show understandable progress over time.
7. Establish a secure foundation for future personalization and optional AI support.

## 5. MVP scope

### In scope

- Account registration, login, and logout (if multi-user authentication is included in the first implementation).
- Create, view, edit, and archive a habit.
- Set a habit name, description (optional), schedule/frequency, and target period (optional).
- Record a habit as completed or missed for a date.
- Prevent accidental duplicate records for the same habit and date.
- For a missed habit, optionally record a reason and a recovery strategy.
- View a basic dashboard with completion counts and a date range.
- Ensure each user can access only their own data.

### Out of scope for the MVP

- AI-generated advice or automated habit changes.
- Friend sharing, public profiles, and social feeds.
- Penalties, rewards, payments, or subscriptions.
- Wearable integrations and push notifications.
- Complex gamification, advanced analytics, or predictive scoring.
- Medical, therapeutic, or diagnostic claims.

## 6. User stories and acceptance criteria

### US-01: Create a habit

**User story:** As a user, I want to create a habit so that I can track an activity I want to perform regularly.

**Acceptance criteria:**
- Given I am authenticated, when I submit a valid habit name and schedule, then the habit is saved and appears in my habit list.
- Given the name is missing or invalid, when I submit the form, then I see a helpful validation message and no habit is created.
- Given I am not authenticated, when I try to create a habit, then the request is rejected or I am asked to sign in.

### US-02: View and update a habit

**User story:** As a user, I want to view and edit my habits so that I can keep their details accurate.

**Acceptance criteria:**
- Given I own a habit, when I open it, then I can see its details.
- Given I own a habit, when I save valid changes, then the updated details are displayed.
- Given a habit belongs to another user, when I try to view or update it, then access is denied without revealing private details.

### US-03: Track daily progress

**User story:** As a user, I want to record whether I completed a habit on a particular date so that I can monitor consistency.

**Acceptance criteria:**
- Given a habit is scheduled for the selected date, when I mark it completed, then one completion record is saved for that habit and date.
- Given a record already exists for that habit and date, when I update the status, then the existing record is updated rather than duplicated.
- Given the selected date is invalid or outside allowed rules, when I submit it, then I receive a validation error.

### US-04: Reflect on a missed habit

**User story:** As a user, I want to record why I missed a habit and how I plan to recover so that I can learn from setbacks.

**Acceptance criteria:**
- Given I mark a habit as missed, when I provide a reason and/or recovery strategy, then the reflection is saved with that date's tracking record.
- Given I do not want to provide a reflection, when I save the missed status, then the status can still be recorded.
- Given I edit a reflection, when I save valid changes, then the updated reflection is stored.
- Reflection content is private to its owner.

### US-05: View progress

**User story:** As a user, I want to see my habit progress so that I can understand how consistently I am following my habits.

**Acceptance criteria:**
- Given I have tracking records, when I open the dashboard, then I see accurate completion and missed counts for the selected period.
- Given I have no tracking records, when I open the dashboard, then I see a helpful empty state.
- Statistics include only the current user's records and respect the selected date range.

## 7. Core data concepts

- **User:** Account identity and authentication data.
- **Habit:** A user-owned activity with a name, optional description, schedule, and active/archive state.
- **HabitEntry:** A dated record for a habit, including status and optional reflection.
- **Reflection:** Reason for missing a habit and a recovery strategy; may be stored as fields on `HabitEntry` in the MVP.

## 8. Non-functional requirements

- **Security:** Enforce authentication and ownership checks on the server.
- **Privacy:** Keep habit and reflection data private by default.
- **Reliability:** Prevent duplicate entries for the same habit and date.
- **Usability:** Provide clear validation, empty, loading, and error states.
- **Accessibility:** Use semantic controls, labels, keyboard navigation, and sufficient contrast.
- **Maintainability:** Separate frontend, backend, and persistence concerns.
- **Performance:** Keep common habit list and daily tracking interactions responsive under expected MVP usage.

## 9. Success measures

Initial product measures to evaluate after launch:
- Users who create at least one habit.
- Users who record a habit entry on multiple days.
- Percentage of active users returning during the following week.
- Percentage of missed entries with a reflection.
- User feedback on whether progress views and reflections are useful.

Targets should be set after baseline usage data is available.

## 10. Assumptions and open decisions

- The first release is a responsive web application.
- Habits are private and owned by one user.
- The product should support recurring schedules; the exact supported frequency options must be confirmed during implementation.
- Time zone and date-boundary behavior must be defined before implementing daily tracking.
- Authentication approach and deployment provider are not yet selected.
- AI features require a separate scope, privacy review, and explicit product decision.
