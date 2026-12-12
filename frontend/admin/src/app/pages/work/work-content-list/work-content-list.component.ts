import { Component, inject } from '@angular/core';
import { ContentListComponent } from '../../../components/content-list/content-list.component';
import { WorkService } from '../../../services/work.service';

@Component({
  selector: 'app-work-content-list',
  imports: [ContentListComponent],
  templateUrl: './work-content-list.component.html',
})
export class WorkContentListComponent {
  private readonly service = inject(WorkService);
  readonly fetchPage = this.service.getAllWorkContent.bind(this.service);
  readonly remove = this.service.deleteWorkContent.bind(this.service);
}
