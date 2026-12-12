import { Component, inject } from '@angular/core';
import { ContentListComponent } from '../../../components/content-list/content-list.component';
import { AboutService } from '../../../services/about.service';

@Component({
  selector: 'app-about-content-list',
  imports: [ContentListComponent],
  templateUrl: './about-content-list.component.html',
})
export class AboutContentListComponent {
  private readonly service = inject(AboutService);
  readonly fetchPage = this.service.getAllAboutContent.bind(this.service);
  readonly remove = this.service.deleteAboutContent.bind(this.service);
}
