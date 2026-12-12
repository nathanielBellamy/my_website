import { Component, inject } from '@angular/core';
import { ContentListComponent } from '../../../components/content-list/content-list.component';
import { GrooveJrService } from '../../../services/groove-jr.service';

@Component({
  selector: 'app-groove-jr-content-list',
  imports: [ContentListComponent],
  templateUrl: './groove-jr-content-list.component.html',
})
export class GrooveJrContentListComponent {
  private readonly service = inject(GrooveJrService);
  readonly fetchPage = this.service.getAllGrooveJrContent.bind(this.service);
  readonly remove = this.service.deleteGrooveJrContent.bind(this.service);
}
