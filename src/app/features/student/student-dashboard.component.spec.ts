import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ContentDataService } from '../../core/services/content-data.service';
import { StudentCommentsService } from '../../core/services/student-comments.service';
import { StudentLearningService } from './student-learning.service';
import { StudentDashboardComponent } from './student-dashboard.component';

describe('Student dashboard weekly history', () => {
  let fixture: ComponentFixture<StudentDashboardComponent>;
  let component: StudentDashboardComponent;
  let load: jasmine.Spy;
  let uid: ReturnType<typeof signal<string>>;
  let error: ReturnType<typeof signal<string>>;
  let logs: ReturnType<typeof signal<Array<{ dateId: string; pointEarned: number }>>>;

  beforeEach(() => {
    uid = signal('student-a');
    error = signal('');
    logs = signal<Array<{ dateId: string; pointEarned: number }>>([]);
    const calendar = Object.assign(Object.create(StudentLearningService.prototype), { activityLogs: logs }) as StudentLearningService;
    load = jasmine.createSpy('loadActivityRange').and.returnValue(Promise.resolve(true));
    TestBed.configureTestingModule({
      imports: [StudentDashboardComponent],
      providers: [
        { provide: ContentDataService, useValue: { currentUserId: uid, students: () => [] } },
        { provide: StudentCommentsService, useValue: { comments: () => [] } },
        { provide: StudentLearningService, useValue: {
          currentYearId: () => '2026', currentMonthId: () => '2026-12', currentWeekStartId: () => '2026-11-30',
          yearOptions: () => [], monthOptionsForYear: () => [],
          weekOptionsForMonth: (month: string) => calendar.weekOptionsForMonth(month),
          weeklyTrackFor: (week: string) => calendar.weeklyTrackFor(week),
          weeklyTotalFor: (week: string) => calendar.weeklyTotalFor(week),
          activityError: error, loadActivityRange: load,
        } },
      ],
    }).overrideComponent(StudentDashboardComponent, { set: { template: '', imports: [] } });
    fixture = TestBed.createComponent(StudentDashboardComponent);
    component = fixture.componentInstance;
  });

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('loads the entire selected week including the previous month on first display', async () => {
    await settle();
    expect(load).toHaveBeenCalledOnceWith('2026-11-30', '2026-12-06', false);
    expect(component['activityReady']()).toBeTrue();
    expect(component['activityLoading']()).toBeFalse();
  });

  it('loads a previous month and displays its earned points', async () => {
    await settle();
    load.and.callFake(async () => {
      logs.set([{ dateId: '2026-11-01', pointEarned: 58 }]);
      return true;
    });
    component['changeMonth']('2026-11');
    component['changeWeek']('2026-10-26');
    await settle();
    expect(load).toHaveBeenCalledWith('2026-10-26', '2026-11-01', false);
    expect(component['weeklyTotal']()).toBe(58);
    component['changeWeek']('2026-11-02');
    await settle();
    expect(load).toHaveBeenCalledWith('2026-11-02', '2026-11-08', false);
    expect(component['weeklyTotal']()).toBe(0);
    expect(component['activityReady']()).toBeTrue();
  });

  it('requests both calendar years when the selected week crosses New Year', async () => {
    await settle();
    component['changeYear']('2027');
    await settle();
    expect(load).toHaveBeenCalledWith('2026-12-28', '2027-01-03', false);
  });

  it('distinguishes a failed read from a genuine zero and allows retry', async () => {
    error.set('Riwayat tidak dapat dimuat.');
    load.and.returnValue(Promise.resolve(false));
    await settle();
    expect(component['activityReady']()).toBeFalse();
    expect(component['activityLoadError']()).toBe('Riwayat tidak dapat dimuat.');
    load.and.returnValue(Promise.resolve(true));
    component['refreshActivity']();
    await settle();
    expect(load).toHaveBeenCalledWith('2026-11-30', '2026-12-06', true);
    expect(component['activityLoadError']()).toBe('');
    expect(component['activityReady']()).toBeTrue();
    expect(component['weeklyTotal']()).toBe(0);
    component['changeMonth']('2026-11');
    component['changeWeek']('2026-10-26');
    await settle();
    expect(load.calls.mostRecent().args[2]).toBeFalse();
  });

  it('ignores a late failure from a previously selected period', async () => {
    await settle();
    let finish!: (loaded: boolean) => void;
    load.and.returnValue(new Promise<boolean>(resolve => { finish = resolve; }));
    component['changeMonth']('2026-11');
    component['changeWeek']('2026-10-26');
    fixture.detectChanges();
    expect(component['activityLoading']()).toBeTrue();
    load.and.returnValue(Promise.resolve(true));
    component['changeMonth']('2026-12');
    fixture.detectChanges();
    finish(false);
    await settle();
    expect(component['activityReady']()).toBeTrue();
    expect(component['activityLoadError']()).toBe('');
  });

  it('reloads on account changes and ignores the previous account response', async () => {
    let finish!: (loaded: boolean) => void;
    load.and.returnValue(new Promise<boolean>(resolve => { finish = resolve; }));
    fixture.detectChanges();
    load.and.returnValue(Promise.resolve(true));
    uid.set('student-b');
    fixture.detectChanges();
    finish(false);
    await settle();
    expect(load.calls.count()).toBe(2);
    expect(component['activityReady']()).toBeTrue();
    expect(component['activityLoadError']()).toBe('');
  });
});
